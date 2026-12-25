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
