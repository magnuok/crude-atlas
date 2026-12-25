import test from 'node:test';
import assert from 'node:assert/strict';
import { licenceOf, parseLicences } from './ensLicences.mjs';

const item = (name, operator, shares, head = 'Company Share (%)') => `<h3><button id="x"><span  class="button__content">
  ${name}
  </span></button></h3><div class="rich-text"><h4>Operator</h4>
<p>${operator}</p><h4>Blocks</h4><ul><li>5604/22</li></ul><h4>Area (km²)</h4><ul><li>14.8: (Gert)</li></ul>
<h4>${head}</h4>
<ul>${shares.map((s) => `<li data-list-item-id="e1">${s}</li>`).join('\n')}</ul></div>`;
const DUC = item('Sole Concession of 8 July 1962', 'TotalEnergies EP Danmark A/S', ['BlueNord Energy Denmark A/S: 36.8 %', 'TotalEnergies EP Danmark A/S (Concessionaire): 31.2 %', 'TotalEnergies Denmark ASW, Filial af TotalEnergies Denmark ASW, INC., USA: 12.0 %', 'Nordsøfonden: 20.0 %']);
const page = `<main>${DUC}
${item('1/06 (Hejre Field)', 'INEOS E&amp;P A/S', ['INEOS E&amp;P A/S: 48', 'INEOS E&amp;P (Norge) Petroleum DK AS: 20', 'INEOS E&amp;P (Petroleum Denmark) ApS :12', 'Nordsøfonden: 20'])}
${item('12/06', 'Petrogas Denmark Aps', ['Petrogas Denmark ApS: 64,35', 'Petrogas E&amp;P UK Limited: 20,65', 'Danoil Exploration A/S: 15'])}
${item('9/99', 'X A/S', ['X A/S: 60'])}</main>`;
const company = (s) => /TOTAL/i.test(s) ? 'TotalEnergies' : /INEOS/i.test(s) ? 'INEOS' : /PETROGAS/i.test(s) ? 'Petrogas' : s.replace(/ (A\/S|ApS)$/, '');
const pairs = (l) => l.owners.map((o) => [o.company, o.share]);

test('the agency’s licence page: operator and shares per licence, a company’s units added up', () => {
  const said = [];
  const l = parseLicences(page, company, (m) => said.push(m));
  assert.deepEqual([...l.keys()], ['DUC', '1/06', '12/06']);
  assert.equal(l.get('DUC').operator, 'TotalEnergies');
  assert.deepEqual(pairs(l.get('DUC')), [['TotalEnergies', 43.2], ['BlueNord Energy Denmark', 36.8], ['Nordsøfonden', 20]]);
  assert.deepEqual(pairs(l.get('1/06')), [['INEOS', 80], ['Nordsøfonden', 20]]);
  assert.deepEqual(pairs(l.get('12/06')), [['Petrogas', 85], ['Danoil Exploration', 15]]);
  assert.match(said.join(), /9\/99.*60 %/, 'shares that do not add up are not used');
});

test('a page without the Sole Concession has changed', () => {
  assert.throws(() => parseLicences('<main></main>', company), /page changed/);
});

const square = (x, y, d) => ({ type: 'Polygon', coordinates: [[[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]]] });
const shape = (LICENCE, POLYGON_NA, geometry) => ({ geometry, properties: { LICENCE, POLYGON_NA } });
const shapes = [shape('DUC', null, square(0, 0, 10)), shape('7/86', 'LULITA', square(20, 0, 2)), shape('5/98', 'HEJRE', square(30, 0, 3)), shape('1/06', 'HEJRE', square(33, 0, 1))];

test('a field’s licence: the one of its name, else the one it lies in', () => {
  assert.equal(licenceOf('Skjold', square(2, 2, 1), shapes), 'DUC');
  assert.equal(licenceOf('Lulita', square(1, 1, 1), shapes), '7/86');
  assert.equal(licenceOf('Hejre', square(30.5, 0, 3), shapes), '5/98', 'the larger part of the field');
  assert.equal(licenceOf('Elsewhere', square(50, 50, 1), shapes), null);
});
