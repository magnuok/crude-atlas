// node --test scripts/companyGroups.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { groupOf } from '../shared/companyGroups.ts';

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
  'gazprom-neft': ['Gazprom Neft PJSC'],
  gazprom: ['Gazprom PJSC', 'Gazprom'],
  nioc: ['National Iranian Oil Co', 'Iranian Offshore Oil', 'Pars Oil and Gas'],
  cnpc: ['PetroChina Co Ltd', 'China National Petroleum Corp', 'CNPC'],
  sinopec: ['China Petroleum & Chemical Corp', 'China Petrochemical Corp'],
  pemex: ['Petróleos Mexicanos EPE', 'Petróleos Mexicanos'],
  // Canada: the AER and GEM name Imperial's operating company, the owners' lists the parent
  'imperial-oil': ['Imperial Oil Ltd', 'Imperial Oil Resources', 'Imperial Oil Resources Ltd - Kearl'],
  'suncor-energy': ['Suncor Energy Inc', 'Suncor Energy'],
  cnooc: ['CNOOC Ltd', 'China National Offshore Oil Corp'],
  cnrl: ['Canadian Natural Resources Ltd', 'Canadian Natural Resources', 'Canadian Natural Upgrading'],
};

test('known groups', () => {
  for (const [id, names] of Object.entries(cases)) for (const n of names) assert.equal(groupOf(n).id, id, n);
  assert.equal(groupOf('Equinor UK Limited').name, 'Equinor');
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
