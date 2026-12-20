import assert from 'node:assert/strict';
import test from 'node:test';
import { anhFields, anhSheet, fieldKey, gemUnitName, monthlyOf, operatorName, qualifies, workbookLinks } from './anh.mjs';

// the first sheet of an ANH "Producción fiscalizada" workbook, as readXlsx gives it
const sheet = [
  [],
  ['AGENCIA NACIONAL DE HIDROCARBUROS'],
  ['PRODUCCION FISCALIZADA DE PETROLEO POR CAMPO (BARRILES POR DIA CALENDARIO - BPDC)'],
  ['enero - febrero 2026'],
  [],
  ['Departamento', 'Municipio', 'Operadora', 'Campo', 'Contrato', 'enero', 'febrero'],
  ['META', 'ACACIAS', 'ECOPETROL S.A.', 'CASTILLA NORTE', 'CUBARRAL', 1000, 900],
  ['META', 'CASTILLA NUEVA', 'ECOPETROL S.A.', 'CASTILLA NORTE', 'CUBARRAL', 200, 0],
  ['CASANARE', 'PAZ DE ARIPORO', 'PERENCO COLOMBIA LIMITED', 'CUERVA OESTE', 'CASANARE ESTE', 50, null],
  ['Total General', null, null, null, null, 1250, 900],
  ['Fuente: ANH / Sistema Oficial de Liquidación y Administración de Regalías - SOLAR'],
];

test('anhSheet: one record per row with the daily averages by month, totals and notes skipped', () => {
  const rows = anhSheet(sheet, 2026);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], { dept: 'META', muni: 'ACACIAS', operator: 'ECOPETROL S.A.', field: 'CASTILLA NORTE', contract: 'CUBARRAL', monthly: [{ y: 2026, m: 1, v: 1000 }, { y: 2026, m: 2, v: 900 }] });
  assert.deepEqual(rows[1].monthly, [{ y: 2026, m: 1, v: 200 }]); // zero months left out
  assert.equal(anhSheet([['Fecha', 'Volumen'], ['x', 1]], 2026), null); // a month sheet of the gas workbook
});

test('workbookLinks: oil and gas workbook per year, "fiscalizada" before an older "balance"', () => {
  const html = `
    <a href="/documents/1/Producci%C3%B3n_Fiscalizada_Crudo_2026_9x9dS8I.xlsx">2026</a>
    <a href="/documents/2/Balance_producci%C3%B3n_de_Gas_2019_7pfHPkU.xlsx">gas 2019</a>
    <a href="/documents/3/Produccion_Fiscalizada_Gas_2019.xlsx">gas 2019</a>
    <a href="/documents/4/Producci%C3%B3n_Fiscalizada_Crudo_2010.xlsx">too old</a>
    <a href="/documents/5/Regalias_2026.xlsx">not production</a>`;
  assert.deepEqual(workbookLinks(html).map((l) => [l.kind, l.year, l.url]), [
    ['gas', 2019, 'https://www.anh.gov.co/documents/3/Produccion_Fiscalizada_Gas_2019.xlsx'],
    ['oil', 2026, 'https://www.anh.gov.co/documents/1/Producci%C3%B3n_Fiscalizada_Crudo_2026_9x9dS8I.xlsx'],
  ]);
});

test('gemUnitName: field, qualifiers (municipality / operator) and project flag from a GEM unit name', () => {
  assert.deepEqual(gemUnitName('Cuerva Oeste (Perenco - Paz de Ariporo) Oil and Gas Field (Casanare, Colombia)'), { base: 'CUERVA OESTE', qualifiers: ['PERENCO', 'PAZ DE ARIPORO'], project: false });
  assert.deepEqual(gemUnitName('Caño Limón Oil and Gas Project (Arauca, Colombia)'), { base: 'CANO LIMON', qualifiers: [], project: true });
  assert.deepEqual(gemUnitName('Rubiales Oil Field (Meta, Colombia)'), { base: 'RUBIALES', qualifiers: [], project: false });
});

test('fieldKey: unified fields and "y"/"and" compare equal', () => {
  assert.equal(fieldKey('UNIFICADO PALOGRANDE'), 'PALOGRANDE');
  assert.equal(fieldKey('Lisama Unificado'), 'LISAMA');
  assert.equal(fieldKey('CARACARA SUR B Y C'), fieldKey('Caracara Sur B and C'));
});

test('qualifies: municipality, department or operator, spaces and accents ignored', () => {
  const row = { dept: 'BOYACA', muni: 'PUERTO BOYACÁ', operator: 'GEOPARK COLOMBIA S.A.S.' };
  assert.ok(qualifies('Puerto Boyaca', row));
  assert.ok(qualifies('Boyacá', row));
  assert.ok(qualifies('Geopark', row));
  assert.ok(qualifies('VILLANUEVA', { dept: 'CASANARE', muni: 'VILLA NUEVA', operator: 'X' }));
  assert.ok(!qualifies('Perenco', row));
});

test('monthlyOf: bbl/d → MSm³ and MMcf/d → GSm³ over the days of the month', () => {
  const [jan] = monthlyOf([{ monthly: [{ y: 2026, m: 1, v: 6289.8 }] }], [{ monthly: [{ y: 2026, m: 1, v: 100 }] }]);
  assert.equal(jan.oil, 0.031); // 6 289.8 bbl/d × 31 d = 31 000 Sm³
  assert.equal(jan.gas, 0.087782); // 100 MMcf/d × 31 d × 0.0283168 = 87.78 million m³
  assert.equal(jan.oe, 0.118782);
});

test('anhFields: rows go to the most specific unit; projects and stale splits get none; aliases; unmatched fields', () => {
  const row = (field, muni, operator, v, extra = {}) => ({ dept: 'META', muni, operator, field, contract: 'C', monthly: [{ y: 2026, m: 1, v }], ...extra });
  const units = [
    { PipelineName: 'Castilla Oil Project (Meta, Colombia)' },
    { PipelineName: 'Castilla Norte (Acacias) Oil Field (Meta, Colombia)' },
    { PipelineName: 'Castilla Norte (Castilla Nueva) Oil Field (Meta, Colombia)' },
    { PipelineName: 'Castilla Norte (Guamal) Oil Field (Meta, Colombia)' },
    { PipelineName: 'Castilla (Castilla Nueva) Oil Field (Meta, Colombia)' },
    { PipelineName: 'Jazmin (Puerto Boyacá) Oil Field (Antioquia, Colombia)' },
    { PipelineName: 'Somewhere Else Oil Field (Meta, Colombia)' },
  ];
  const oil = [
    row('CASTILLA NORTE', 'ACACIAS', 'ECOPETROL S.A.', 1000),
    row('CASTILLA NORTE', 'CASTILLA NUEVA', 'ECOPETROL S.A.', 200),
    row('CASTILLA', 'CASTILLA NUEVA', 'ECOPETROL S.A.', 3000),
    row('NARE UNIFICADO', 'PUERTO NARE', 'ECOPETROL S.A.', 7000),
    row('ABEJAS', 'PAZ DE ARIPORO', 'PERENCO COLOMBIA LIMITED', 2800),
  ];
  const { reported, unmatched, to } = anhFields({ oil, gas: [] }, units);
  const of = (i) => reported.get(units[i]);
  assert.equal(to, '2026-01');
  assert.equal(of(1).rows.length, 1);
  assert.equal(of(1).rows[0].muni, 'ACACIAS');
  assert.equal(of(2).rows[0].muni, 'CASTILLA NUEVA');
  assert.equal(of(3).rows.length, 0); // Guamal: no such row any more – the field is on the other units
  assert.equal(of(3).last12, 0);
  assert.equal(of(4).rows[0].field, 'CASTILLA');
  assert.equal(of(0).rows.length, 0); // the project: everything is on the fields
  assert.equal(of(5).rows[0].field, 'NARE UNIFICADO'); // alias, whatever the municipality
  assert.equal(of(5).name, 'NARE UNIFICADO');
  assert.ok(Math.abs(of(5).oil12 - (7000 * 31) / 6.2898 / 1e6) < 1e-6);
  assert.equal(reported.has(units[6]), false); // not an ANH field – keeps GEM's estimate
  assert.deepEqual(unmatched.map((u) => [u.field, Math.round(u.bpd)]), [['ABEJAS', Math.round(2800 / 12)]]);
});

test('operatorName: legal forms and branch suffixes dropped', () => {
  assert.equal(operatorName('ECOPETROL S,A,'), 'Ecopetrol');
  assert.equal(operatorName('GRAN TIERRA ENERGY COLOMBIA GMBH SUCURSAL COLOMBIA'), 'Gran Tierra Energy Colombia');
  assert.equal(operatorName('PAREX RESOURCES COLOMBIA LTD. SUCURSAL'), 'Parex Resources Colombia');
});
