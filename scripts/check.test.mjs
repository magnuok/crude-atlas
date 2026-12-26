import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mboed, twhToMboed, countryTotals, referenceTotals, checkCountries, checkWorld, checkOfficialWorld, checkRefineries, checkFacilityCaps, checkCompanyCountries, checkShares, splitCompanies, checkParts, checkIdle, checkBasis, duplicateCandidates, checkDuplicates, wholeCandidates, checkWholes, errorsIn, failedSources, report, snapshotProblems } from './checkCore.mjs';

const row = (id, name, country, oe12, lon = 10, lat = 60, region = 'cis') => ({ id, name, country, oe12, lon, lat, region });
const eia = (code, name, oilTwh, gasTwh) => ({ code, name, oilProductionTwh: oilTwh, gasProductionTwh: gasTwh, oilProductionYear: 2024, gasProductionYear: 2024 });
const base = { tolerance: [0.65, 1.5], minMboed: 0.1, world: 0.1, countries: {}, missing: {}, distinct: [] };

test('units: Sm³ o.e. a year and TWh a year to Mboe/d', () => {
  assert.equal(Math.round(mboed(245.27) * 100) / 100, 4.23); // Norway, Sodir
  assert.equal(Math.round(twhToMboed(2606) * 100) / 100, 4.2); // Norway, EIA
});

test('country totals key on ISO3 and skip fields without production', () => {
  const t = countryTotals([row('a', 'A', 'NO', 100), row('b', 'B', 'UK', 50), row('c', 'C', 'NO', 0)]);
  assert.equal(t.get('NOR').fields, 1);
  assert.equal(t.get('GBR').code, 'UK');
});

test('a country within tolerance passes; outside it is an error', () => {
  const ours = countryTotals([row('a', 'A', 'NO', 245), row('b', 'B', 'CA', 100)]);
  const ref = referenceTotals([eia('NOR', 'Norway', 1180, 1426), eia('CAN', 'Canada', 3450, 2170)]);
  const f = checkCountries(ours, ref, base);
  assert.equal(f.filter((x) => x.country === 'NOR').length, 0);
  const ca = f.find((x) => x.country === 'CAN');
  assert.equal(ca.level, 'error');
  assert.equal(ca.code, 'country-off');
});

test('a known deviation inside its accepted range is listed, not an error; outside it is', () => {
  const ours = countryTotals([row('b', 'B', 'CA', 100)]);
  const ref = referenceTotals([eia('CAN', 'Canada', 3450, 2170)]);
  const ratio = mboed(100) / twhToMboed(5620);
  const ok = checkCountries(ours, ref, { ...base, countries: { CAN: { min: ratio - 0.05, max: ratio + 0.05, why: 'oil sands' } } });
  assert.equal(ok[0].level, 'known');
  const off = checkCountries(ours, ref, { ...base, countries: { CAN: { min: ratio + 0.1, max: ratio + 0.2, why: 'oil sands' } } });
  assert.equal(off[0].level, 'error');
});

test('a known deviation that is now within tolerance asks for the baseline to be cleaned', () => {
  const ours = countryTotals([row('a', 'A', 'NO', 245)]);
  const ref = referenceTotals([eia('NOR', 'Norway', 1180, 1426)]);
  const f = checkCountries(ours, ref, { ...base, countries: { NOR: { min: 0.4, max: 0.6, why: 'x' } } });
  assert.equal(f[0].code, 'baseline-stale');
  assert.equal(f[0].level, 'warning');
});

test('a producer with no fields is an error unless accepted', () => {
  const ref = referenceTotals([eia('MOZ', 'Mozambique', 0, 380)]);
  assert.equal(checkCountries(new Map(), ref, base)[0].code, 'country-missing');
  assert.equal(checkCountries(new Map(), ref, { ...base, missing: { MOZ: 'Coral FLNG not in GEM' } })[0].level, 'known');
});

test('small producers are not checked', () => {
  const ref = referenceTotals([eia('ALB', 'Albania', 20, 0)]);
  assert.equal(checkCountries(new Map(), ref, base).length, 0);
});

test('the world total is an error past its tolerance', () => {
  assert.equal(checkWorld(160, 165, 0.1).length, 0);
  assert.equal(checkWorld(130, 165, 0.1)[0].level, 'error');
});

test('look-alike producing fields close together are duplicate candidates; reviewed pairs are not', () => {
  const rows = [row('kz-a', 'Kashagan', 'KZ', 30), row('kz-b', 'Kashagan Oil Project', 'KZ', 31, 10.1), row('kz-c', 'Tengiz', 'KZ', 50), row('kz-d', 'Kashagan', 'KZ', 20, 40)];
  const c = duplicateCandidates(rows, {});
  assert.deepEqual(c.map((x) => [x.a.id, x.b.id].sort()), [['kz-a', 'kz-b']]);
  assert.equal(duplicateCandidates(rows, { reviewed: [['kz-b', 'kz-a']] }).length, 0);
});

test('a big unreviewed duplicate candidate is an error, a small one a warning', () => {
  const big = duplicateCandidates([row('a', 'Azeri', 'AZ', 14), row('b', 'Azeri Field', 'AZ', 14)], {});
  assert.equal(checkDuplicates(big, { errorKboed: 100 })[0].level, 'error');
  const small = duplicateCandidates([row('a', 'Azeri', 'AZ', 2), row('b', 'Azeri Field', 'AZ', 2)], {});
  assert.equal(checkDuplicates(small, { errorKboed: 100 })[0].level, 'warning');
});

test('the report lists errors first and says what to do', () => {
  const md = report([{ level: 'warning', code: 'x', text: 'w' }, { level: 'error', code: 'y', text: 'e' }], { world: 'World 164 Mboe/d' });
  assert.ok(md.indexOf('e') < md.indexOf('w'));
  assert.match(md, /World 164/);
  assert.equal(errorsIn([{ level: 'error' }, { level: 'known' }]), 1);
});

test('two fields of one authority\'s register are never duplicate candidates', () => {
  const rows = [row('a', 'Oseberg', 'NO', 9, 2.8, 60.5, 'no'), row('b', 'Oseberg Sør', 'NO', 3, 2.8, 60.4, 'no'), row('c', 'Oseberg Oil Asset', 'NO', 3, 2.8, 60.45, 'eu')];
  const c = duplicateCandidates(rows, { registers: ['no'] });
  assert.deepEqual(c.map((x) => [x.a.id, x.b.id].sort().join()), ['a,c', 'b,c']);
});

test('a producer the reference has no figure for can be accepted', () => {
  const ours = countryTotals([row('a', 'Liza', 'GY', 20)]);
  const ref = referenceTotals([eia('GUY', 'Guyana', 0, 0)]);
  assert.equal(checkCountries(ours, ref, base)[0].level, 'warning');
  assert.equal(checkCountries(ours, ref, { ...base, noReference: { GUY: 'EIA has no 2024 figure' } })[0].level, 'known');
});

test('a source snapshot: far fewer features, an older cutoff or a production jump are problems', () => {
  const prev = { counts: { fields: 100 }, productionCutoff: '2026-09', production: 245 };
  assert.deepEqual(snapshotProblems(prev, { counts: { fields: 98 }, productionCutoff: '2026-10', production: 250 }), []);
  assert.match(snapshotProblems(prev, { counts: { fields: 40 }, productionCutoff: '2026-10', production: 250 })[0], /fields fell/);
  assert.match(snapshotProblems(prev, { counts: { fields: 100 }, productionCutoff: '2026-08', production: 250 })[0], /cutoff went back/);
  assert.match(snapshotProblems(prev, { counts: { fields: 100 }, productionCutoff: '2026-10', production: 120 })[0], /production fell/);
  assert.match(snapshotProblems(prev, { counts: { fields: 100 }, productionCutoff: '2026-10', production: 500 })[0], /production rose/);
  // a snapshot from before production was recorded has nothing to compare
  assert.deepEqual(snapshotProblems({ counts: {} }, { counts: {}, production: 500 }), []);
});

test('checkOfficialWorld: missing volumes warn; implausible ones stop the publish', () => {
  assert.deepEqual(checkOfficialWorld({ code: 'WORL', liquidsKbd: 103000, liquids12Kbd: 104000, gasBcm: 4100 }), []);
  assert.equal(checkOfficialWorld(null)[0].level, 'warning');
  assert.equal(checkOfficialWorld({ code: 'WORL', gasBcm: 4100 })[0].level, 'warning');
  // a wrong series or unit: barrels a day read as thousands, bcf read as bcm
  assert.equal(checkOfficialWorld({ code: 'WORL', liquidsKbd: 103, gasBcm: 4100 })[0].code, 'official-off');
  assert.equal(checkOfficialWorld({ code: 'WORL', liquidsKbd: 103000, gasBcm: 145000 })[0].level, 'error');
});

const ref = (id, country, cap, active = true, type = 'refinery') => ({ id, name: id, country, type, cap, active });

test('checkRefineries: above the reference is an error, below a warning, accepted ranges are known', () => {
  const rows = [ref('a', 'CA', 4300), ref('b', 'FR', 1100), ref('c', 'IN', 800), ref('d', 'BR', 2400), ref('e', 'BR', 900, false)];
  const out = checkRefineries(rows, { reference: { CA: 1900, FR: 1150, IN: 5200, BR: 2300 }, tolerance: [0.5, 1.4], countries: { IN: { min: 0.1, max: 0.3, why: 'OGIM lists few of India’s refineries' } } });
  const by = Object.fromEntries(out.map((f) => [f.code + ':' + f.text.slice(0, 6), f.level]));
  assert.equal(out.find((f) => f.text.startsWith('Canada') || f.text.includes('CA')).level, 'error');
  assert.equal(out.filter((f) => f.level === 'error').length, 1);
  assert.equal(out.find((f) => f.text.includes('IN')).level, 'known');
  assert.ok(!out.some((f) => f.text.includes('BR')), JSON.stringify(by)); // the closed one does not count
});

test('checkFacilityCaps: flows no terminal or refinery has', () => {
  const out = checkFacilityCaps([ref('Milford', 'US', 95000, true, 'terminal'), ref('Ulsan', 'KR', 880), ref('Big', 'XX', 2400)]);
  assert.deepEqual(out.map((f) => f.level), ['error', 'error']);
});

test('checkCompanyCountries: a company with more in a country than the country produces', () => {
  const official = new Map([['IR', 9000], ['NO', 4200]]);
  const out = checkCompanyCountries([{ name: 'NIOC', byCountry: new Map([['IR', 12500]]) }, { name: 'Equinor', byCountry: new Map([['NO', 1400]]) }], official, { max: 1.1 });
  assert.equal(out.length, 1);
  assert.match(out[0].text, /NIOC/);
  assert.equal(out[0].level, 'warning');
});

test('checkShares: shares given as 0–1 instead of percent', () => {
  const field = (id, share) => ({ id, name: id, share });
  const wrong = Array.from({ length: 24 }, (_, i) => field(`f${i}`, 0.94));
  const out = checkShares([{ name: 'A', fields: wrong }, { name: 'B', fields: wrong.map((f) => ({ ...f, share: 0.06 })) }]);
  assert.equal(out.length, 1);
  assert.equal(out[0].level, 'error');
  assert.match(out[0].text, /24 fields/);
  assert.deepEqual(checkShares([{ name: 'A', fields: [field('f1', 0.9), field('f2', null)] }]), [], 'a small owner alone, and one whose share is not known');
});

test('checkShares: owners of a field above 100 %', () => {
  const out = checkShares([{ name: 'A', fields: [{ id: 'f1', name: 'F1', share: 60 }] }, { name: 'B', fields: [{ id: 'f1', name: 'F1', share: 60 }, { id: 'f2', name: 'F2', share: 100 }] }]);
  assert.equal(out.length, 1);
  assert.match(out[0].text, /F1.*120/);
});

test('checkCompanyCountries: a country whose field estimates are an accepted deviation gives a known finding', () => {
  const out = checkCompanyCountries([{ name: 'CNPC', byCountry: new Map([['SS', 276]]) }], new Map([['SS', 140]]), { max: 1.1, known: new Map([['SS', 'estimates from before the war']]) });
  assert.equal(out[0].level, 'known');
  assert.match(out[0].text, /before the war/);
});

test('failedSources: the sources whose last build failed, why, and how old their data is', () => {
  const lines = failedSources({ sources: {
    no: { fetchedAt: '2026-12-22T18:00:00Z' },
    uk: { fetchedAt: '2026-12-13T08:00:00Z', lastError: { at: '2026-12-22T18:35:00Z', message: 'sanity check failed:\ncutoff went back' } },
    new: { lastError: { at: '2026-12-22T18:35:00Z', message: 'fetch failed' } },
  } });
  assert.deepEqual(lines, ['uk: sanity check failed: cutoff went back (keeps its data from 2026-12-13)', 'new: fetch failed (has no data)']);
  assert.deepEqual(failedSources({ sources: {} }), []);
});

test('failedSources: a source that was built with part of it missing is listed with what is missing', () => {
  const problems = ['UK: HTTP 500 (keeps its last published areas)', 'DK: C2027/01 has no readable holder'];
  assert.deepEqual(failedSources({ sources: { storage: { fetchedAt: '2026-12-22T18:00:00Z', problems }, no: { problems: [] } } }), problems.map((p) => `storage: ${p}`));
});

const unit = (id, fullName, oe12, extra = {}) => ({ id, name: fullName.replace(/ (Oil|Gas).*/, ''), fullName, country: 'CN', region: 'asia', operator: 'Daqing Oilfield', oe12, oil12: oe12, gas12: 0, lon: 125, lat: 46, ...extra });
const project = unit('p', 'Daqing Oil and Gas Project (Heilongjiang, China)', 40);
const pairs = (rows, o) => wholeCandidates(rows, o).map((c) => [c.whole.id, c.part.id]);

test('a producing field close to a project of the same operator may be counted inside it, whatever its name', () => {
  assert.deepEqual(pairs([project, unit('f', 'Lamadian Oil Field (Heilongjiang, China)', 4)]), [['p', 'f']]);
  for (const kind of ['Complex', 'Block', 'Concession', 'Permit']) assert.equal(pairs([{ ...project, fullName: `Somewhere Oil and Gas ${kind} (China)` }, unit('f', 'Lamadian Oil Field (China)', 4)]).length, 1, kind);
});

test('fields of another operator or country, far away, tiny or of the other product are not inside the project', () => {
  const f = (extra, oe12 = 4) => pairs([project, unit('f', 'Lamadian Oil Field (China)', oe12, extra)]).length;
  assert.equal(f({ operator: 'Sinopec' }), 0);
  assert.equal(f({ operator: null }), 0);
  assert.equal(f({ country: 'RU' }), 0);
  assert.equal(f({ lon: 135 }), 0);
  assert.equal(f({}, 0.1), 0);
  assert.equal(f({ oil12: 0, gas12: 4 }), 0); // the project's figure is oil only: this gas is not in it
  assert.equal(pairs([unit('a', 'A Oil Field (China)', 9), unit('b', 'B Oil Field (Block 9, China)', 4)]).length, 0); // no project in the name itself
});

test('two projects side by side are reported once', () => {
  assert.equal(pairs([project, { ...project, id: 'q', fullName: 'Jilin Oil Project (China)', oe12: 5, oil12: 5 }]).length, 1);
});

test('fields reviewed as separate from a project are not reported again; a new one is', () => {
  const rows = [project, unit('f', 'Lamadian Oil Field (China)', 4), unit('g', 'Gulong Oil Field (China)', 4)];
  assert.deepEqual(pairs(rows, { separate: { p: { why: 'x', fields: ['f'] } } }), [['p', 'g']]);
  assert.deepEqual(pairs([project, unit('f', 'Lamadian Oil Field (China)', 4)], { separate: { f: { why: 'x', fields: ['p'] } } }), []); // either way round
});

test('pairs already reviewed as distinct fields, and countries whose official total is spread over the fields, are left out', () => {
  const rows = [project, unit('f', 'Lamadian Oil Field (China)', 4)];
  assert.deepEqual(pairs(rows, { reviewed: [['f', 'p']] }), []);
  assert.deepEqual(pairs(rows, { allocated: ['CN'] }), []);
});

test('a big unreviewed field near a project asks for a review but does not stop the publish', () => {
  const [big] = checkWholes(wholeCandidates([project, unit('f', 'Lamadian Oil Field (China)', 10)]), { reviewKboed: 100 });
  assert.equal(big.level, 'review');
  assert.match(big.text, /overlaps\.mjs/);
  assert.equal(errorsIn([big]), 0);
  assert.match(report([big], {}), /### To review/);
  assert.equal(checkWholes(wholeCandidates([project, unit('f', 'Lamadian Oil Field (China)', 2)]), { reviewKboed: 100 })[0].level, 'warning');
});

test('the monthly refresh lists the problems also when no source failed as a whole', () => {
  // one country of the CO₂ storage down: the build succeeds, only the manifest knows
  const yml = readFileSync('.github/workflows/data-refresh.yml', 'utf8');
  const step = yml.slice(yml.indexOf('- name: Report failed sources'));
  assert.match(step, /build\.mjs --failures/);
  assert.doesNotMatch(/if: (.*)/.exec(step)[1], /outputs\.failed/);
});

test('one company under two names: by the name, and by who owns the fields it operates', () => {
  const co = (name, equity12, operated12 = 0, fields = []) => ({ name, equity12, operated12, fields });
  const f = (id, share) => ({ id, share, oe12: 5 });
  const operators = new Map([['f1', 'Zed Drilling'], ['f2', 'Zed Drilling'], ['f3', 'Joint Company']]);
  const companies = [
    co('Newco Energy Inc', 6, 0, [f('f1', 100), f('f2', 95), f('f3', 50)]), co('Newco Resources LLC', 2), co('Newco Petroleum', 0.001),
    co('Zed Drilling', 0, 10), co('Joint Company', 0, 5), co('Other', 2.5, 0, [f('f3', 50)]),
    co('National Oil Corp', 9), co('National Gas Holding', 9),
  ];
  const found = splitCompanies(companies, operators);
  assert.deepEqual(found.map((x) => x.level), ['warning', 'warning']);
  assert.match(found[0].text, /Zed Drilling.*98 %.*Newco Energy/);
  assert.match(found[1].text, /Newco Energy \(newco-energy, 103 kboe\/d\) and Newco Resources \(newco-resources, 34 kboe\/d\)/);
  assert.deepEqual(splitCompanies(companies, operators, { apart: { 'newco-resources': 'its own company', 'zed-drilling': 'a contractor' } }), [], 'looked at');
});

test('a region whose fields are not what the app says they are is reported', () => {
  const reported = { oe12: 5, prodYear: 2026 }, estimate = { oe12: 5, prodYear: 2020, prodBasis: 'estimate' }, silent = { oe12: 0 };
  assert.deepEqual(checkBasis('no', [reported, silent], 'reported'), []);
  assert.deepEqual(checkBasis('me', [estimate, silent], 'estimates'), []);
  assert.deepEqual(checkBasis('us', [estimate, reported], 'mixed'), []);
  assert.match(checkBasis('me', [estimate, reported], 'estimates')[0].text, /me: 1 of 2 producing fields .*reported.*placeCore/);
  assert.match(checkBasis('no', [estimate, reported], 'reported')[0].text, /no: 1 of 2 producing fields .*estimate.*placeCore/);
});

test('a field far smaller than the parts left out of the totals for it is reported', () => {
  const f = (id, name, oe12, partOf) => ({ id, name, oe12, partOf });
  const fields = [f('w', 'Marcellus - Diversified Production', 1), f('a', 'A', 60, 'w'), f('b', 'B', 50, 'w'), f('ok', 'Whole', 100), f('c', 'C', 120, 'ok'), f('small', 'S', 0.1), f('d', 'D', 0.5, 'small')];
  const found = checkParts(fields);
  assert.equal(found.length, 1);
  assert.match(found[0].text, /Marcellus - Diversified Production \(w, 17 kboe\/d\).*2 parts.*1896 kboe\/d/);
  assert.deepEqual(checkParts([{ ...fields[0], prodYear: 2025 }, { ...fields[1], prodYear: 2023 }, { ...fields[2], prodYear: 2020 }]), [], 'older estimates than the field’s own');
  assert.deepEqual(checkParts([f('me-field-khazzan-phase-1', 'Khazzan', 1), f('me-field-khazzan', 'K', 90, 'me-field-khazzan-phase-1')]), [], 'a pair reviewed by hand');
});

test('a large recent estimate that is left out for the field’s status is reported until someone has looked', () => {
  const f = (id, idleOe, idleYear, rawStatus = 'mothballed') => ({ id, name: id, idleOe, idleYear, rawStatus });
  const found = checkIdle([f('me-field-new', 19, 2025), f('me-field-old', 19, 2010), f('me-field-small', 0.1, 2025), { id: 'x', name: 'X', oe12: 5 }, f('sa-field-loran-1-gas-phase', 7.7, 2025),
    { ...f('me-field-part', 25, 2025), partOf: 'me-field-whole' }, // a part is counted with its whole
    f('us-field-marcellus-gone-gas-asset', 1, 2025)], 2026); // the US is listed per operator: an idle one is an operator that has left
  assert.equal(found.length, 1);
  assert.match(found[0].text, /me-field-new.*mothballed.*327 kboe\/d.*2025/);
});
