/**
 * Reads the cells of an old-format Excel workbook (.xls, BIFF8 in a Compound File) – enough for the
 * regulators' statistical tables (AER ST39/ST53): strings, numbers, formula results. No styles, dates are numbers.
 * The npm "xlsx" package that reads .xls is no longer updated there and has open advisories, so this small reader
 * does the job instead (checked against Python's xlrd on the AER files).
 *
 *   readXls(buffer) → [{ name, rows: (string|number|null)[][] }]
 */

const ENDOFCHAIN = 0xfffffffe;

/** The streams of a Compound File (CFB): name → Buffer. Only regular (not mini) streams are read. */
function cfbStreams(buf) {
  if (buf.readUInt32LE(0) !== 0xe011cfd0 || buf.readUInt32LE(4) !== 0xe11ab1a1) throw new Error('not a Compound File (old .xls)');
  const sectorSize = 1 << buf.readUInt16LE(0x1e);
  const sector = (n) => buf.subarray((n + 1) * sectorSize, (n + 2) * sectorSize);
  // the FAT's sectors: 109 in the header, the rest in DIFAT sectors
  const fatSectors = [];
  for (let i = 0; i < 109; i++) {
    const s = buf.readUInt32LE(0x4c + i * 4);
    if (s < ENDOFCHAIN - 1) fatSectors.push(s);
  }
  for (let d = buf.readUInt32LE(0x44), n = buf.readUInt32LE(0x48); n > 0 && d < ENDOFCHAIN - 1; n--) {
    const s = sector(d);
    for (let i = 0; i < sectorSize / 4 - 1; i++) {
      const v = s.readUInt32LE(i * 4);
      if (v < ENDOFCHAIN - 1) fatSectors.push(v);
    }
    d = s.readUInt32LE(sectorSize - 4);
  }
  const fat = [];
  for (const s of fatSectors) {
    const sec = sector(s);
    for (let i = 0; i < sectorSize / 4; i++) fat.push(sec.readUInt32LE(i * 4));
  }
  const chain = (start, size) => {
    const parts = [];
    for (let s = start, guard = 0; s < ENDOFCHAIN - 1 && guard < fat.length; s = fat[s], guard++) parts.push(sector(s));
    const all = Buffer.concat(parts);
    return size == null ? all : all.subarray(0, size);
  };
  const dir = chain(buf.readUInt32LE(0x30));
  const cutoff = buf.readUInt32LE(0x38);
  const streams = new Map();
  for (let off = 0; off + 128 <= dir.length; off += 128) {
    const e = dir.subarray(off, off + 128);
    const type = e[0x42];
    if (type !== 2) continue; // 2 = stream
    const name = e.subarray(0, Math.max(0, e.readUInt16LE(0x40) - 2)).toString('utf16le');
    const size = e.readUInt32LE(0x78);
    if (size < cutoff) continue; // mini streams: not needed for workbooks of any size
    streams.set(name, chain(e.readUInt32LE(0x74), size));
  }
  return streams;
}

/** An RK value: a number packed in 30 bits (integer or the high part of a double, either possibly ÷ 100). */
export function rk(v) {
  let n;
  if (v & 2) n = v >> 2;
  else {
    const b = Buffer.alloc(8);
    b.writeUInt32LE((v & 0xfffffffc) >>> 0, 4);
    n = b.readDoubleLE(0);
  }
  return v & 1 ? n / 100 : n;
}

/**
 * Strings of the shared string table, which may run on in CONTINUE records: a string cut there carries on after a
 * new options byte (its characters can switch between 8- and 16-bit there).
 */
function sharedStrings(parts) {
  let pi = 0, pos = 8; // after cstTotal, cstUnique
  let cur = parts[0];
  const out = [];
  const unique = cur.readUInt32LE(4);
  const need = (n) => {
    if (pos + n <= cur.length) return;
    if (pos >= cur.length) { cur = parts[++pi]; pos = 0; }
  };
  for (let i = 0; i < unique && cur; i++) {
    need(3);
    const cch = cur.readUInt16LE(pos);
    let flags = cur[pos + 2];
    pos += 3;
    let rich = 0, ext = 0;
    if (flags & 0x08) { need(2); rich = cur.readUInt16LE(pos); pos += 2; }
    if (flags & 0x04) { need(4); ext = cur.readUInt32LE(pos); pos += 4; }
    let s = '', left = cch;
    while (left > 0) {
      if (pos >= cur.length) { cur = parts[++pi]; pos = 0; flags = cur[pos]; pos += 1; }
      const wide = flags & 1;
      const fit = Math.min(left, Math.floor((cur.length - pos) / (wide ? 2 : 1)));
      s += wide ? cur.subarray(pos, pos + fit * 2).toString('utf16le') : cur.subarray(pos, pos + fit).toString('latin1');
      pos += fit * (wide ? 2 : 1);
      left -= fit;
    }
    // formatting runs and extended data may also run on
    let skip = rich * 4 + ext;
    while (skip > 0) {
      if (pos >= cur.length) { cur = parts[++pi]; pos = 0; }
      const n = Math.min(skip, cur.length - pos);
      pos += n;
      skip -= n;
    }
    out.push(s);
  }
  return out;
}

const unicodeString = (b, pos, lenBytes) => {
  const cch = lenBytes === 1 ? b[pos] : b.readUInt16LE(pos);
  const flags = b[pos + lenBytes];
  const start = pos + lenBytes + 1;
  return flags & 1 ? b.subarray(start, start + cch * 2).toString('utf16le') : b.subarray(start, start + cch).toString('latin1');
};

/** The sheets of a .xls workbook with their cell values. */
export function readXls(buffer) {
  const streams = cfbStreams(Buffer.from(buffer));
  const wb = streams.get('Workbook') ?? streams.get('Book');
  if (!wb) throw new Error('no Workbook stream – not an Excel 97–2003 file');
  const records = [];
  for (let pos = 0; pos + 4 <= wb.length;) {
    const type = wb.readUInt16LE(pos), len = wb.readUInt16LE(pos + 2);
    records.push({ type, pos, data: wb.subarray(pos + 4, pos + 4 + len) });
    pos += 4 + len;
  }
  const sheetAt = new Map(); // BOF position → name
  let sst = [];
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    if (r.type === 0x0085) sheetAt.set(r.data.readUInt32LE(0), unicodeString(r.data, 6, 1));
    if (r.type === 0x00fc) {
      const parts = [r.data];
      while (records[i + 1]?.type === 0x003c) parts.push(records[++i].data);
      sst = sharedStrings(parts);
    }
  }
  const sheets = [];
  let sheet = null, pendingFormula = null;
  const set = (row, col, v) => {
    const rows = sheet.rows;
    while (rows.length <= row) rows.push([]);
    const r = rows[row];
    while (r.length < col) r.push(null);
    r[col] = v;
  };
  for (const { type, pos, data: d } of records) {
    if (type === 0x0809) {
      sheet = sheetAt.has(pos) ? { name: sheetAt.get(pos), rows: [] } : null;
      if (sheet) sheets.push(sheet);
      continue;
    }
    if (!sheet) continue;
    switch (type) {
      case 0x00fd: set(d.readUInt16LE(0), d.readUInt16LE(2), sst[d.readUInt32LE(6)] ?? null); break; // LABELSST
      case 0x0203: set(d.readUInt16LE(0), d.readUInt16LE(2), d.readDoubleLE(6)); break; // NUMBER
      case 0x027e: set(d.readUInt16LE(0), d.readUInt16LE(2), rk(d.readInt32LE(6))); break; // RK
      case 0x00bd: { // MULRK
        const row = d.readUInt16LE(0), first = d.readUInt16LE(2), n = (d.length - 6) / 6;
        for (let k = 0; k < n; k++) set(row, first + k, rk(d.readInt32LE(4 + k * 6 + 2)));
        break;
      }
      case 0x0204: set(d.readUInt16LE(0), d.readUInt16LE(2), unicodeString(d, 6, 2)); break; // LABEL
      case 0x0006: { // FORMULA: a cached number, or a string in the STRING record that follows
        const row = d.readUInt16LE(0), col = d.readUInt16LE(2);
        if (d.readUInt16LE(12) === 0xffff) {
          if (d[6] === 0) pendingFormula = { row, col };
          else if (d[6] === 1) set(row, col, d[8] ? 1 : 0);
        } else set(row, col, d.readDoubleLE(6));
        break;
      }
      case 0x0207: // STRING
        if (pendingFormula) set(pendingFormula.row, pendingFormula.col, unicodeString(d, 0, 2));
        pendingFormula = null;
        break;
      case 0x000a: sheet = null; break; // EOF
      default:
    }
  }
  return sheets;
}
