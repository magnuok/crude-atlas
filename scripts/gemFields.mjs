/**
 * Fields added to a GEM region from other sources (oil sands, state wells, British Columbia), and GEM's sub-units.
 */
import { areaKm2, compactProduction, feature, labelPoint, round, slug, titleCase } from './lib.mjs';
import { supersededIds } from './basins.mjs';
import { fieldParts, overlapOf } from './overlaps.mjs';
import { operatorName } from './aer.mjs';
import { operatorName as rrcOperatorName } from './rrc.mjs';
import { log } from './gemFeeds.mjs';
import { hcOf } from './gemText.mjs';
import { STATES, stoppedStatus } from './gemReports.mjs';

/** The operators' parts of a field's production (0–1) as owners with shares in percent: none of these sources has the equity. */
export const percentOwners = (operators, name) => operators.map((o) => ({ company: name(o.company), share: round(o.share * 100, 2) })).filter((o) => o.share > 0);

/** `id`, or where a field has it already `id-suffix`, `id-suffix-2`, … */
export function freeId(id, suffix, fields) {
  const taken = new Set(fields.map((f) => f.npdid));
  if (!taken.has(id)) return id;
  const base = `${id}-${suffix}`;
  let free = base;
  for (let n = 2; taken.has(free); n++) free = `${base}-${n}`;
  return free;
}

/** An oil sands scheme GEM has no unit for (petrinexFields' schemes) as a field at its batteries. */
export function addOilSandsScheme(REGION, sc, { fieldFeatures, fieldInfo, fieldDocs, refYears }) {
  let id = slug(sc.name);
  id = freeId(id, slug(sc.approvals[0] ?? 'scheme'), fieldInfo);
  const refYear = sc.last12 > 0 ? Number(sc.to.slice(0, 4)) : null;
  if (refYear) refYears.add(refYear);
  const opName = (o) => (sc.source === 'aer' ? operatorName(o) : titleCase(operatorName(o)));
  const operator = opName(sc.operator);
  const name = sc.source === 'aer' ? sc.name : titleCase(sc.name);
  const props = {
    id: `${REGION.id}-field-${id}`,
    npdid: id,
    kind: 'field',
    country: 'CA',
    countryName: 'Canada',
    name,
    fullName: `${name} (oil sands${sc.approvals.length ? `, AER approval${sc.approvals.length > 1 ? 's' : ''} ${sc.approvals.slice(0, 4).join(', ')}${sc.approvals.length > 4 ? ' …' : ''}` : ''})`,
    status: refYear ? 'Producing' : stoppedStatus(sc) ?? 'Unknown',
    rawStatus: null,
    hc: 'OIL',
    area: 'Alberta',
    areaKm2: null,
    basin: 'Western Canada Sedimentary Basin',
    operator,
    productionType: 'oil sands in-situ',
    discoveryYear: null,
    startYear: null,
    locationAccuracy: 'approximate',
    oe12: round(sc.last12, 4),
    oil12: round(sc.oil12, 4),
    gas12: round(sc.gas12, 4),
    prodYear: refYear,
    remainingOe: null,
    recoverableOe: null,
    url: null,
  };
  const licensees = percentOwners(sc.operators, opName);
  fieldFeatures.push(feature({ type: 'Point', coordinates: sc.point }, props));
  fieldInfo.push({ ...props, licensees, monthly: sc.monthly });
  const note = sc.source === 'aer'
    ? `Production is the crude bitumen reported to the Alberta Energy Regulator for ${sc.approvals.length > 1 ? `${sc.approvals.length} in-situ schemes of ${operator}` : 'this in-situ scheme'} (AER ST53, approval${sc.approvals.length > 1 ? 's' : ''} ${sc.approvals.join(', ')}; monthly to ${sc.to}) – not an estimate. Global Energy Monitor has no unit for ${sc.approvals.length > 1 ? 'them' : 'it'}: the position is the middle of the operator's oil sands batteries in the ${sc.area} area as reported to Petrinex, so it is approximate.`
    : `Production is reported monthly to Petrinex by ${sc.batteries} oil sands batter${sc.batteries > 1 ? 'ies' : 'y'} of ${operator} within ${15} km of each other (to ${sc.to}) – not an estimate; the AER lists the operator's schemes${sc.approvals.length ? ` (approval${sc.approvals.length > 1 ? 's' : ''} ${sc.approvals.slice(0, 6).join(', ')}${sc.approvals.length > 6 ? ' …' : ''})` : ''}, Global Energy Monitor has no unit for them. Named after the largest battery; the position is that battery's legal location (approximate). Source: Petrinex public data, © Government of Alberta.`;
  fieldDocs.push({
    npdid: id,
    name,
    note,
    description: [],
    images: [],
    reserves: null,
    licensees: licensees.map((l) => ({ ...l, sdfi: null })),
    operators: operator ? [{ company: operator, from: null, to: null }] : [],
    statusHistory: [],
    investmentExpected: null,
    production: compactProduction(sc.monthly),
  });
}

/** Wells no GEM unit takes, one field (ND) or pool (NM) – a point at their middle; its id, or null without a position. */
export function addStateGroup(REGION, g, { fieldFeatures, fieldInfo, fieldDocs, refYears }) {
  const S = STATES[g.state];
  if (!g.point) {
    log(`${g.state}: ${g.group} has no well position – left out`);
    return null;
  }
  const place = titleCase(g.group.replace(/\s*;\s*/, '; ').replace(/\s+/g, ' ').trim());
  const name = g.hasUnits ? `${place} (other operators)` : place;
  let id = slug(`${S.abbr} ${name}`);
  id = freeId(id, '2', fieldInfo);
  const refYear = g.last12 > 0 ? Number(g.to.slice(0, 4)) : null;
  if (refYear) refYears.add(refYear);
  const operator = g.operator ? rrcOperatorName(g.operator) : null;
  const props = {
    id: `${REGION.id}-field-${id}`,
    npdid: id,
    kind: 'field',
    country: 'US',
    countryName: 'United States',
    name,
    fullName: `${place} ${S.unit} (${g.state}, United States)${g.hasUnits ? ' – operators Global Energy Monitor lists no unit for' : ''}`,
    status: refYear ? 'Producing' : stoppedStatus(g) ?? 'Unknown',
    rawStatus: null,
    hc: hcOf('', g.oil12, g.gas12),
    area: g.state,
    areaKm2: null,
    basin: S.basin(g.point),
    operator,
    productionType: null,
    discoveryYear: null,
    startYear: null,
    locationAccuracy: 'approximate',
    oe12: round(g.last12, 4),
    oil12: round(g.oil12, 4),
    gas12: round(g.gas12, 4),
    prodYear: refYear,
    remainingOe: null,
    recoverableOe: null,
    url: null,
  };
  const licensees = percentOwners(g.operators, rrcOperatorName);
  fieldFeatures.push(feature({ type: 'Point', coordinates: g.point }, props));
  fieldInfo.push({ ...props, licensees, monthly: g.monthly });
  const ops = g.operators.slice(0, 4).map((o) => `${rrcOperatorName(o.company)} ${Math.round(o.share * 100)} %`).join(', ');
  fieldDocs.push({
    npdid: id,
    name,
    note: `Production is reported monthly per well to ${S.short} (${g.wells} producing wells in the ${place} ${S.unit}${g.hasUnits ? ' operated by companies Global Energy Monitor has no unit for here' : ', which Global Energy Monitor has no unit for'}; to ${g.to}) – not an estimate. Operators: ${ops}. The position is the middle of the wells, weighted by their production, so it is approximate; the operators stand in for the owners.`,
    description: [],
    images: [],
    reserves: null,
    licensees: licensees.map((l) => ({ ...l, sdfi: null })),
    operators: operator ? [{ company: operator, from: null, to: null }] : [],
    statusHistory: [],
    investmentExpected: null,
    production: compactProduction(g.monthly),
  });
  return props.id;
}

/**
 * A field GEM lists whole beside its operator units (the Wolfcamp and Bone Spring plays across Texas and New Mexico)
 * keeps GEM's estimate while its parts – counted through it only – carry the regulators' production. When every part
 * has reported production, the whole becomes their sum.
 */
export function rollUpParts(fieldFeatures, fieldInfo, fieldDocs, reportedIds) {
  const info = new Map(fieldInfo.map((x) => [x.id, x]));
  const partsOf = new Map();
  for (const x of fieldInfo) if (x.partOf) partsOf.set(x.partOf, [...(partsOf.get(x.partOf) ?? []), x]);
  for (const [pid, parts] of partsOf) {
    if (reportedIds.has(pid)) continue;
    const parent = info.get(pid);
    if (!parts.every((x) => reportedIds.has(x.id))) {
      if (parts.some((x) => reportedIds.has(x.id))) log(`roll-up: ${parent.name} keeps GEM's estimate – ${parts.filter((x) => !reportedIds.has(x.id)).length} of its ${parts.length} parts have none reported`);
      continue;
    }
    const by = new Map();
    for (const x of parts) for (const r of x.monthly) {
      const k = r.y * 12 + r.m - 1;
      const v = by.get(k) ?? { y: r.y, m: r.m, oil: 0, gas: 0, ngl: 0, cond: 0, oe: 0, water: null };
      for (const key of ['oil', 'gas', 'ngl', 'cond', 'oe']) v[key] = round(v[key] + (r[key] ?? 0), 6);
      by.set(k, v);
    }
    const monthly = [...by.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
    const sum = (k) => round(parts.reduce((t, x) => t + (x[k] ?? 0), 0), 4);
    const was = parent.oe12;
    const upd = { oil12: sum('oil12'), gas12: sum('gas12'), oe12: sum('oe12'), prodYear: Math.max(...parts.map((x) => x.prodYear ?? 0)) || null, prodBasis: undefined, status: 'Producing' };
    Object.assign(parent, upd, { monthly });
    const feat = fieldFeatures.find((f) => f.properties.id === pid);
    Object.assign(feat.properties, upd);
    const doc = fieldDocs.find((d) => d.npdid === parent.npdid);
    const states = [...new Set(parts.map((x) => x.area).filter(Boolean))].join(' and ');
    doc.note = `Production is the sum of the ${parts.length} operator units shown as its parts, each reported monthly to its state's regulator (${states}) – not Global Energy Monitor's estimate for the play as a whole. Operators not listed by Global Energy Monitor here are shown on their own and not included.`;
    doc.production = compactProduction(monthly);
    for (const x of parts) {
      const d = fieldDocs.find((dd) => dd.npdid === x.npdid);
      d.note = d.note.replace(`which GEM also lists with its own estimate – totals on the map count ${parent.name} only.`, `which GEM also lists whole – on the map ${parent.name} is the sum of its parts, and totals count it only.`);
    }
    reportedIds.add(pid);
    log(`roll-up: ${parent.name} = its ${parts.length} parts' reported production, ${round(upd.oe12, 1)} MSm³ o.e./y (GEM's estimate ${round(was, 1)})`);
  }
}

/** A BCER field area (bcFields) as a field: reported monthly production, the operators' shares of it as licensees. */
export function addBcField(REGION, f, fieldGeometry, { fieldFeatures, fieldInfo, fieldDocs, refYears }) {
  if (!f.geometry) return;
  let id = slug(f.name);
  id = freeId(id, 'bc', fieldInfo);
  const refYear = f.oe12 > 0 ? Number(f.to.slice(0, 4)) : null;
  if (refYear) refYears.add(refYear);
  const liquids = f.oil12 + f.cond12, total = liquids + f.gas12;
  const hc = !total ? null : f.gas12 / total > 0.8 ? (f.cond12 > f.oil12 ? 'GAS/CONDENSATE' : 'GAS') : liquids / total > 0.85 ? 'OIL' : 'OIL/GAS';
  const operator = f.operators[0]?.company ?? null;
  const name = titleCase(f.name);
  const props = {
    id: `${REGION.id}-field-${id}`,
    npdid: id,
    kind: 'field',
    country: 'CA',
    countryName: 'Canada',
    name,
    fullName: `${name} (BCER field area ${f.code})`,
    status: refYear ? 'Producing' : stoppedStatus(f) ?? 'Unknown',
    rawStatus: null,
    hc,
    area: 'British Columbia',
    areaKm2: f.outline ? areaKm2(f.geometry) : null,
    basin: 'Western Canada Sedimentary Basin',
    operator,
    productionType: null,
    discoveryYear: null,
    startYear: null,
    locationAccuracy: f.outline ? 'exact' : 'approximate',
    oe12: round(f.oe12, 4),
    oil12: round(liquids, 4),
    gas12: round(f.gas12, 4),
    prodYear: refYear,
    remainingOe: null,
    recoverableOe: null,
    url: null,
  };
  // the BCER publishes operators, not equity: each operator's share of the area's production stands in for ownership
  const licensees = f.operators.map((o) => ({ company: o.company, share: o.share })).filter((o) => o.share > 0);
  fieldFeatures.push(feature(f.outline ? fieldGeometry(f.geometry) : f.geometry, props));
  fieldInfo.push({ ...props, licensees, monthly: f.monthly });
  const first = f.monthly.find((x) => x.oe > 0);
  fieldDocs.push({
    npdid: id,
    name,
    note: `Production is reported monthly to the BC Energy Regulator for the ${f.wells} well completions in field area ${f.code}${first ? `, from ${first.y}` : ''} to ${f.to} – not an estimate. Gas is raw gas as produced; oil and condensate are listed apart. The BCER publishes operators, not owners: the companies listed are the operators with their share of the last 12 months' production. ${f.outline ? 'Outline: BCER field boundaries (DataBC).' : 'No outline published: the position is the median of the producing wells.'} Contains information licensed under the BC Energy Regulator Open Data Licence.`,
    description: [],
    images: [],
    reserves: null,
    licensees: licensees.map((l) => ({ ...l, sdfi: null })),
    operators: operator ? [{ company: operator, from: null, to: null }] : [],
    statusHistory: [],
    investmentExpected: null,
    production: compactProduction(f.monthly),
  });
}

/** An oil sands mine from the AER (aerFields) as a field: reported monthly bitumen, owners from MINES. */
export function addMine(REGION, m, { fieldFeatures, fieldInfo, fieldDocs, refYears }) {
  let id = slug(m.name);
  id = freeId(id, 'mine', fieldInfo);
  const refYear = m.last12 > 0 ? Number(m.to.slice(0, 4)) : null;
  if (refYear) refYears.add(refYear);
  const operator = m.owners[0][0];
  const props = {
    id: `${REGION.id}-field-${id}`,
    npdid: id,
    kind: 'field',
    country: 'CA',
    countryName: 'Canada',
    name: m.name,
    fullName: `${m.name} (oil sands mine)`,
    status: refYear ? 'Producing' : 'Unknown',
    rawStatus: null,
    hc: 'oil',
    area: 'Alberta',
    areaKm2: null,
    basin: null,
    operator,
    productionType: 'oil sands mining',
    discoveryYear: null,
    startYear: null,
    locationAccuracy: 'approximate',
    oe12: round(m.last12, 4),
    oil12: round(m.last12, 4),
    gas12: 0,
    prodYear: refYear,
    remainingOe: null,
    recoverableOe: null,
    url: null,
  };
  const licensees = m.owners.map(([company, share]) => ({ company, share }));
  fieldFeatures.push(feature({ type: 'Point', coordinates: m.coords }, props));
  fieldInfo.push({ ...props, licensees, monthly: m.monthly });
  fieldDocs.push({
    npdid: id,
    name: m.name,
    note: `Production is the crude bitumen reported to the Alberta Energy Regulator for plant ${m.facility} (${m.aerName}; AER ST39, monthly to ${m.to}) – not an estimate. Global Energy Monitor has no production for the oil sands mines; owners from the companies' reports, the position is the plant site.`,
    description: [],
    images: [],
    reserves: null,
    licensees: licensees.map((l) => ({ ...l, sdfi: null })),
    operators: [{ company: operator, from: null, to: null }],
    statusHistory: [],
    investmentExpected: null,
    production: compactProduction(m.monthly),
  });
}

/**
 * GEM lists some big fields twice: the field and, as units of their own, the company assets or development
 * phases inside it (see subunitIds in basins.mjs), and some under names no rule can match (overlaps.mjs). Each part gets `partOf` (the field's id) and `sub`, which
 * production totals skip: 1 – the field has no operator, so the part still counts for its operator; 2 – the
 * field carries the operator itself, so the part counts nowhere. Company equity follows the same rule with
 * owners: a part's owners count only when the field has none.
 */
export function markSubunits(fieldFeatures, fieldInfo, fieldDocs, standalone = new Set()) {
  // points added from a regulator's wells (`standalone`) are neither parts nor wholes: GEM does not list them
  const all = fieldFeatures
    .filter((f) => (f.properties.oe12 > 0 || f.properties.idleOe) && !standalone.has(f.properties.id))
    .map((f) => {
      const [lon, lat] = labelPoint(f.geometry);
      const { id, name, oe12, prodYear, idleOe, idleYear, area, country, operator } = f.properties;
      return { id, name, oe12: oe12 || idleOe, lon, lat, year: prodYear ?? idleYear, area, country, operator, idle: !(oe12 > 0) };
    });
  const points = all.filter((p) => !p.idle), counted = new Set(points.map((p) => p.id));
  const parentOf = fieldParts(points);
  // a field that does not produce (idleFields.mjs) is still a part, but never the whole a producing one is counted in
  if (all.length > points.length) for (const [id, of] of fieldParts(all)) if (!counted.has(id) && counted.has(of) && !parentOf.has(of)) parentOf.set(id, of);
  const superseded = supersededIds(all);
  const info = new Map(fieldInfo.map((x) => [x.id, x]));
  for (const f of fieldFeatures) {
    const parentId = parentOf.get(f.properties.id);
    if (!parentId) continue;
    const parent = info.get(parentId), own = info.get(f.properties.id);
    f.properties.partOf = parentId;
    f.properties.sub = parent.operator ? 2 : 1;
    Object.assign(own, { partOf: parentId, sub: f.properties.sub });
    if (parent.licensees.length) own.licensees = [];
    if (parent.operator) own.operator = null;
    const doc = fieldDocs.find((d) => d.npdid === f.properties.npdid);
    doc.partOf = { id: parentId, name: parent.name };
    const why = overlapOf(f.properties.id)?.why;
    const old = !why && superseded.get(f.properties.id) === parentId;
    doc.note = why
      ? `${doc.note} GEM lists this production twice: ${why}. Totals on the map count ${parent.name} only.`
      : old
      ? `${doc.note} This is an operator's older estimate (${f.properties.prodYear ?? f.properties.idleYear}): GEM has figures from ${parent.prodYear} for the same field by operator, so totals on the map leave it out and count ${parent.name} and the field's other current units.`
      : `${doc.note} This unit is part of ${parent.name}, which GEM also lists with its own estimate – totals on the map count ${parent.name} only.`;
  }
  log(`sub-units: ${parentOf.size} producing units are parts of another field (${round([...parentOf.keys()].reduce((s, id) => s + info.get(id).oe12, 0), 1)} MSm³ o.e./y left out of totals)`);
}
