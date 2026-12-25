// node --test scripts/companyGroups.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUPS, currentCompany, groupOf } from '../shared/companyGroups.ts';

const cases = {
  equinor: ['Equinor Energy AS', 'Equinor UK Limited', 'Equinor Canada', 'Equinor ASA', 'Statoil ASA'],
  shell: ['A/S Norske Shell', 'Sarawak Shell', 'Shell PLC', 'BG Karachaganak', 'Shell Egypt'],
  exxonmobil: ['XTO Energy Inc', 'ExxonMobil Guyana', 'Exxon Mobil Corp', 'Esso Norge AS', 'ExxonMobil Production Deutschland; Wintershall Dea'],
  totalenergies: ['TotalEnergies EP Norge AS', 'TotalEnergies E&P Nederland [TO BE DELETED]', 'TotalEnergies SE'],
  eni: ['Eni; Sonatrach', 'Eni SpA', 'ENI Energy Netherlands', 'Eni méxico, S. de R.L. de C.V. y Citla Energy B14'],
  'saudi-aramco': ['Saudi Arabian Oil Co'],
  bp: ['BPX Operating Co', 'BP PLC', 'BP Exploration (Caspian Sea)', 'BP'],
  'aker-bp': ['Aker BP ASA'],
  occidental: ['Anadarko/Sonatrach/Eni', 'Oxy Usa Wtp LP', 'Occidental Petroleum Corp'],
  chevron: ['Chevron USA', 'Chevron Offshore (Thailand) [TO BE DELETED] Ltd', 'Noble Energy'],
  gazprom: ['Gazprom PJSC', 'Gazprom'],
  cnpc: ['PetroChina Co Ltd', 'China National Petroleum Corp', 'CNPC'],
  sinopec: ['China Petroleum & Chemical Corp', 'China Petrochemical Corp'],
  pemex: ['Petróleos Mexicanos EPE', 'Petróleos Mexicanos'],
  // Canada: the AER and GEM name Imperial's operating company, the owners' lists the parent
  'imperial-oil': ['Imperial Oil Ltd', 'Imperial Oil Resources', 'Imperial Oil Resources Ltd - Kearl'],
  cnooc: ['CNOOC Ltd', 'China National Offshore Oil Corp'],
  // one company under several names in the sources
  'suncor-energy': ['Suncor Energy Inc', 'Suncor Energy', 'Suncor'],
  'cenovus-energy': ['Cenovus', 'Cenovus Energy Inc', 'Husky Oil China'],
  'murphy-oil': ['Murphy Oil Corp', 'Murphy Oil Company', 'Murphy Expl. & Prod. Co. - USA'],
  dno: ['DNO ASA', 'DNO Norge AS', 'DNO North Sea (UK) Limited', 'DNO Iraq'],
  orlen: ['ORLEN SA', 'ORLEN Upstream Norway AS'],
  ovintiv: ['Ovintiv Inc', 'Ovintiv Usa', 'Ovintiv Mid-Continent', 'Ovintiv Canada'],
  mewbourne: ['Mewbourne Holdings Inc', 'Mewbourne Oil'],
  mitsui: ['Mitsui & Co Ltd', 'Mitsui E&P Australia'],
  // operating companies whose names do not say whose they are
  rosneft: ['Rosneft PJSC', 'RN-Yuganskneftegaz', 'Samotlorneftegaz', 'Bashneft-Dobycha', 'JSC Verkhnechonskneftegaz'],
  'gazprom-neft': ['Gazprom Neft PJSC', 'Gaspromneft-NNG'],
  lukoil: ['LUKOIL PJSC', 'TPP Langepasneftegaz'],
  nioc: ['National Iranian Oil Co', 'Iranian Offshore Oil', 'Pars Oil and Gas', 'Karoon Oil and Gas Production', 'Iranian Central Oil Fields'],
  // mergers: the company of today
  devon: ['Devon Energy Corp', 'Coterra Energy Inc', 'Cimarex Energy'],
  'sm-energy': ['Sm Energy', 'Civitas Permian Operating LLC', 'Extraction Oil & Gas'],
  'expand-energy': ['Expand Operating', 'Chesapeake Appalachia', 'Swn Production (Louisiana)', 'Indigo Minerals'],
  'crescent-energy': ['Crescent Energy Co', 'Silverbow Resources', 'Vital Energy', 'Javelin Energy Partners Mgmt'],
  cnrl: ['Canadian Natural Resources Ltd', 'Canadian Natural Resources', 'Canadian Natural Upgrading'],
};

test('known groups', () => {
  for (const [id, names] of Object.entries(cases)) for (const n of names) assert.equal(groupOf(n).id, id, n);
  assert.equal(groupOf('Equinor UK Limited').name, 'Equinor');
});

test('a name of two words or more goes without the words for a unit or a country', () => {
  for (const [a, b] of [
    ['Permian Resources Operating LLC', 'Permian Resources'],
    ['Talos Energy Offshore LLC', 'Talos Energy'],
    ['Merit Energy Company', 'Merit Energy'],
    ['Frontera Energy Colombia Corp Sucursal Colombia', 'Frontera Energy Corp'],
    ['Vista Energy Argentina SAU', 'Vista Energy SAB de CV'],
    ['Otto Energy (Louisiana) LLC', 'Otto Energy'],
    ['Spirit Energy Nederland B.V.', 'Spirit Energy'],
    ['Perenco Colombia Ltd', 'Perenco SA'],
    ['Hibiscus Petroleum Bhd', 'Hibiscus Petroleum'],
  ]) assert.equal(groupOf(a).id, groupOf(b).id, a);
  assert.equal(groupOf('Permian Resources Operating LLC').name, 'Permian Resources');
});

test('companies that only share a word stay apart', () => {
  const apart = [
    ['Karoon Energy Ltd', 'Karoon Oil and Gas Production'], ['Crescent Energy Co', 'Crescent Petroleum'], ['Crescent Energy Co', 'Crescent Point Energy U.S.'],
    ['Dana Gas PJSC', 'Dana Petroleum'], ['Spur Petroleum', 'Spur Energy Partners LLC'], ['Discovery Operating', 'Discovery Natural Resources LLC'],
    ['Surge Energy Inc', 'Surge Energy US Holdings Co'], ['Imperial Oil', 'Imperial Oil & Gas Pty Ltd'], ['Tokyo Gas Co Ltd', 'Tokyo Electric Power'],
    ['National Petroleum (Jordan)', 'National Petroleum Corporation of Namibia'], ['Petroleum Development Oman', 'Petroleum Development'], ['Oil India Ltd', 'Oil Australia (Majuko)'],
  ];
  for (const [a, b] of apart) assert.notEqual(groupOf(a).id, groupOf(b).id, `${a} / ${b}`);
});

test('an id from an old link or a saved company still finds the company', () => {
  assert.equal(currentCompany('suncor').id, 'suncor-energy');
  assert.equal(currentCompany('coterra-energy').id, 'devon');
  assert.equal(currentCompany('dno-norge').id, 'dno');
  assert.equal(currentCompany('rn-yuganskneftegaz').id, 'rosneft');
  assert.equal(currentCompany('equinor').id, 'equinor');
  // every id and every name of today is its own
  for (const { id, name } of GROUPS) assert.equal(groupOf(name).id, id, name);
  for (const { id } of GROUPS) assert.equal(currentCompany(id).id, id);
});

test('fallback strips legal suffixes only', () => {
  assert.deepEqual(groupOf('Cox Operating LLC'), { id: 'cox-operating', name: 'Cox Operating' });
  assert.deepEqual(groupOf('Antero Resources [TO BE DELETED]'), { id: 'antero-resources', name: 'Antero Resources' });
  assert.deepEqual(groupOf('Talos Energy'), { id: 'talos-energy', name: 'Talos Energy' });
  assert.equal(groupOf('Oil and Natural Gas Corp Ltd').id, 'ongc');
  assert.equal(groupOf('').id, '');
  // look-alikes that are not part of the group
  assert.equal(groupOf('APA Group').id, 'apa-group');
  assert.equal(groupOf('APA Corp').id, 'apa');
  assert.equal(groupOf('Chevron Phillips Chemical').id, 'chevron-phillips-chemical');
  assert.equal(groupOf('Norilskgazprom').id, 'norilskgazprom');
  assert.notEqual(groupOf('Imperial Oil & Gas Pty Ltd').id, 'imperial-oil');
  assert.equal(groupOf('Gazprom Transgaz Tomsk LLC').id, 'gazprom');
});
