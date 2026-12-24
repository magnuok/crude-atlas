import { test } from 'node:test';
import assert from 'node:assert/strict';
import { basinName } from './fetch-climatetrace.mjs';

const name = (raw) => basinName(raw).name;

test('a basin outside the USA: basin and kind of field', () => {
  assert.equal(name('Norway_Northern North Sea_Conventional shelf'), 'Northern North Sea – conventional shelf');
  assert.equal(name('Kuwait_OtherBasins_OtherResources'), 'Other basins');
  assert.equal(basinName('Norway_Northern North Sea_Conventional shelf').offshore, true);
  assert.equal(basinName('Kuwait_OtherBasins_OtherResources').offshore, false);
});

test('a play in the USA is written another way: play, what it yields, state', () => {
  assert.equal(name('Marcellus Dry Gas PA'), 'Marcellus – dry gas, Pennsylvania');
  assert.equal(name('Williston Light Oil ND (Bakken)'), 'Williston (Bakken) – light oil, North Dakota');
  assert.equal(name('Anadarko - Hugoton Extra-Heavy Oil OK (Mid-Continent Other)'), 'Anadarko - Hugoton (other Mid-Continent) – extra-heavy oil, Oklahoma');
  assert.equal(name('Great Basin and Range Acid Gas WY (Rockies Other Mission Canyon)'), 'Great Basin and Range (Mission Canyon) – acid gas, Wyoming');
  assert.notEqual(name('Delaware Dry Gas NM (Permian Other)'), name('Delaware Dry Gas NM'), 'two areas, two names');
  assert.equal(name('Appalachian Condensate WV (Other)'), 'Appalachian – condensate, West Virginia');
  assert.equal(basinName('Eagle Ford Dry Gas TX (Burgos)', 'MEX').name, 'Eagle Ford (Burgos) – dry gas', 'the Mexican side is not in Texas');
  assert.equal(name('Palo Duro Light Oil TX (Palo Duro)'), 'Palo Duro – light oil, Texas');
  assert.equal(name('Crazy Mountains Light Oil MT (Other Montana)'), 'Crazy Mountains – light oil, Montana');
});

test('fields and rest areas in California', () => {
  assert.equal(name('Kern River CA'), 'Kern River – California');
  assert.equal(name('Los Angeles CA (Wilmington)'), 'Los Angeles (Wilmington) – California');
  assert.equal(name('Los Angeles CA (Remaining Los Angeles Basin)'), 'Los Angeles (other fields) – California');
  assert.equal(name('Remaining Western US Other Basin CA'), 'Other basins – California');
  assert.deepEqual([name('Ventura CA (Offshore Ventura Basin)'), basinName('Ventura CA (Offshore Ventura Basin)').offshore], ['Ventura (offshore) – California', true]);
});

test('the Gulf of Mexico is named, and is offshore', () => {
  assert.equal(name('Deep Water Medium Oil (Mars)'), 'US Gulf, deep water (Mars) – medium oil');
  assert.equal(name('Shallow Water Medium Oil TX'), 'US Gulf, shallow water – medium oil, Texas');
  assert.equal(basinName('Ultra Deep Water Light Oil').offshore, true);
  assert.equal(basinName('Marcellus Dry Gas PA').offshore, false);
});

test('a name written in a way nobody has seen yet is shown as it is, never empty', () => {
  assert.equal(name('Something New'), 'Something New');
  assert.equal(name('Norway_'), 'Norway_');
});
