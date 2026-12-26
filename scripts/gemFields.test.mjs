import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freeId, markSubunits, percentOwners } from './gemFields.mjs';

test('the operators’ parts of a field’s production (0–1) are owners’ shares in percent', () => {
  assert.deepEqual(percentOwners([{ company: 'A', share: 0.9413 }, { company: 'B', share: 0.0587 }, { company: 'C', share: 0.00001 }], (n) => `${n} Inc`), [{ company: 'A Inc', share: 94.13 }, { company: 'B Inc', share: 5.87 }]);
});

test('two fields of one name get ids of their own, also a third', () => {
  const fields = [{ npdid: 'cti-lindbergh' }];
  assert.equal(freeId('maskwa', '13497', fields), 'maskwa');
  assert.equal(freeId('cti-lindbergh', '13497', fields), 'cti-lindbergh-13497');
  fields.push({ npdid: 'cti-lindbergh-13497' });
  assert.equal(freeId('cti-lindbergh', '13497', fields), 'cti-lindbergh-13497-2');
});

test('a mothballed phase stays a part of its field, and a mothballed field is not the whole of a producing one', () => {
  const run = (whole, part) => {
    const make = (id, name, npdid, x) => ({ id, name, npdid, operator: 'Pars Oil and Gas', country: 'IR', licensees: [{ name: 'NIOC', share: 100 }], oe12: 0, prodYear: null, ...x });
    const info = [make('me-field-south-pars', 'South Pars', 1, whole), make('me-field-south-pars-phase-14-gas-phase', 'South Pars (Phase 14) Gas Phase', 2, part)];
    const features = info.map(({ licensees: _, ...p }) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [52, 26.5] }, properties: { ...p } }));
    const docs = info.map((x) => ({ npdid: x.npdid, note: 'Estimate.' }));
    markSubunits(features, info, docs);
    return { part: features[1].properties, doc: docs[1], info: info[1] };
  };
  const produces = (oe12) => ({ oe12, prodYear: 2025 }), idle = (idleOe) => ({ idleOe, idleYear: 2025 });
  const a = run(produces(200), idle(25));
  assert.equal(a.part.partOf, 'me-field-south-pars');
  assert.match(a.doc.note, /part of South Pars/);
  assert.deepEqual(a.info.licensees, []);
  assert.equal(run(idle(200), produces(25)).part.partOf, undefined);
});
