import assert from 'node:assert/strict';
import test from 'node:test';
import { parseOwners, withoutEditorsMarks } from './gemText.mjs';

test('GEM’s editing mark is taken out of company names, wherever it stands and however it is spelt', () => {
  const clean = (owner) => JSON.parse(withoutEditorsMarks(JSON.stringify({ Owner: owner }))).Owner;
  assert.equal(clean('Bashneft [TO BE DELETED]'), 'Bashneft');
  assert.equal(clean('Hindustan Oil Exploration [TO BE DELETED] Co Ltd [26.9%]'), 'Hindustan Oil Exploration Co Ltd [26.9%]');
  assert.equal(clean('Amodaimi Oil [TO BE DLELETED] Co [20%]; CRS [TO BE DELTED] [14%]'), 'Amodaimi Oil Co [20%]; CRS [14%]');
});

test('other brackets stay: shares, "unknown %", parts of a name', () => {
  for (const s of ['Shell PLC [67.5%]; Other [unknown %]', 'Karachaganak [Western]']) assert.equal(withoutEditorsMarks(s), s);
});

test('owners come out with their name and share only', () => {
  assert.deepEqual(parseOwners(withoutEditorsMarks('Gazprom Neft [TO BE DELETED] [50.0%]; Shell PLC [50.0%]')).map((o) => [o.company, o.share]), [['Gazprom Neft', 50], ['Shell PLC', 50]]);
});

const shares = (parent, owner) => parseOwners(parent, owner).map((o) => [o.company, o.share]);

test('an owner GEM has no share for is kept, without a share', () => {
  assert.deepEqual(shares('TotalEnergies SE [20.0%]; QatarEnergy [0.0%]', 'TotalEnergies SE [20%]; QatarEnergy [0%]'), [['TotalEnergies SE', 20], ['QatarEnergy', null]]);
  assert.deepEqual(shares('BP PLC [60.5%]; Chevron Corp; Woodside Energy Group Ltd', 'BP PLC [60.5%]; Chevron Corp; Woodside Energy Ltd').map((o) => o[1]), [60.5, null, null]);
  assert.deepEqual(shares('BP PLC [0.0%]; Eni SpA [0.0%]'), [['BP PLC', null], ['Eni SpA', null]]);
});

test('the one owner without a share has what the direct owners leave', () => {
  // Prudhoe Bay: Hilcorp Alaska is Hilcorp Energy
  assert.deepEqual(shares('ConocoPhillips Corp [36.5%]; Exxon Mobil Corp [36.4%]; Hilcorp Energy Co [0.0%]', 'ConocoPhillips Corp [36.5%]; Exxon Mobil Corp [36.4%]; Hilcorp Alaska LLC [26.4%]').at(-1), ['Hilcorp Energy Co', 26.4]);
  // two direct owners of one parent
  assert.deepEqual(shares('AGL Energy Ltd [15.0%]; Shell PLC [0.0%]', 'Queensland Gas Co Ltd [68%]; BG International Ltd [17%]; Agl Upstream Infrastructure Investments Pty Ltd [15%]'), [['AGL Energy Ltd', 15], ['Shell PLC', 85]]);
  // one direct owner shared by two parents
  assert.deepEqual(shares('Suncor Energy Inc [49.0%]; National Oil Corp [0.0%]', 'Harouge Oil Operations Co [100%]').at(-1), ['National Oil Corp', 51]);
});

test('a share is not guessed where the direct owners do not settle it', () => {
  // Block 15: Eni and BP share two companies, and GEM has only half of Eni's part
  assert.deepEqual(shares('Exxon Mobil Corp [36.0%]; Equinor ASA [12.0%]; Sonangol EP [10.0%]; Eni SpA [9.0%]; BP PLC [0.0%]', 'Esso Exploration Angola Ltd [36%]; Azule Energy Exploration (Angola) Ltd [24%]; Azule Energy Angola BV [18%]; Equinor Angola Block 15 AS [12%]; Sonangol EP [10%]').at(-1), ['BP PLC', null]);
  assert.deepEqual(shares('Gazprom PJSC [50.0%]; Aktsept LLC [0.0%]; Akvila LLC [0.0%]', 'Severneftegazprom LLC [100%]').map((o) => o[1]), [50, null, null]);
});

test('a direct owner that bears the parent’s name gives its share', () => {
  assert.deepEqual(shares('Chevron Corp [30.0%]; China National Offshore Oil Corp [0.0%]; Exxon Mobil Corp [0.0%]', 'ExxonMobil Guyana Ltd [45%]; Hess Guyana Exploration Ltd [30%]; CNOOC Petroleum Guyana Ltd [25%]'), [['Chevron Corp', 30], ['China National Offshore Oil Corp', 25], ['Exxon Mobil Corp', 45]]);
});

test('owners without a share are left out where the others have it all', () => {
  assert.deepEqual(shares('National Oil Corp [50.0%]; TotalEnergies SE [50.0%]; Letterone Investment Holdings SA [0.0%]', 'National Oil Corp [50%]; TotalEnergies SE [50%]').length, 2);
});

test('a company of the parent’s name that others own too gives only the rest', () => {
  assert.deepEqual(shares('Zarubezhneft JSC [49.0%]; Gazprom Neft PJSC [0.0%]', 'Gazpromneft-Salym LLC [100%]').at(-1), ['Gazprom Neft PJSC', 51]);
});
