import test from 'node:test';
import assert from 'node:assert/strict';
import { plantFeeds } from './plantFeeds.mjs';

const KARSTO = 'no-facility-286169', KOLLSNES = 'no-facility-286729', NYHAMNA = 'no-facility-364693';
const field = (id, name, oe12, transport, status = 'Producing') => ({ id, name, oe12, transport, status });
// the texts are the Norwegian Offshore Directorate's
const FIELDS = [
  field('ah', 'Aasta Hansteen', 6.51, 'Gas from Aasta Hansteen is transported via the Polarled pipeline to the terminal at Nyhamna. Light oil is offloaded to shuttle tankers and transported to the market.'),
  field('dv', 'Dvalin', 1.73, 'The well stream is transported via pipeline to Heidrun for processing at a dedicated gas processing module. The gas is exported via Polarled to Nyhamna and then via Gassled to the market.'),
  field('he', 'Heidrun', 3.28, 'The gas is exported via Haltenpipe to the Tjeldbergodden terminal and via the Åsgard Transport System (ÅTS) to the Kårstø terminal. The Dvalin gas is exported via Polarled to the Nyhamna terminal.'),
  field('ol', 'Ormen Lange', 7.89, 'The well stream is transported in two multiphase pipelines to the Nyhamna terminal for processing. Condensate is exported by ship from Nyhamna.'),
  field('ir', 'Irpa', 0, 'The gas will be exported via Polarled to the terminal at Nyhamna.', 'Approved for production'),
  field('fe', 'Fenja', 0.42, 'The oil is stored at the Njord B facility and transferred to shuttle tankers. The gas is exported via Åsgard Transport System (ÅTS).'),
  field('ve', 'Veslefrikk', 0, 'The gas was exported through Statpipe to the Kårstø terminal.', 'Shut down'),
  field('no-field-43651', 'Brage', 1.18, 'The oil is transported by pipeline to the Oseberg field and further through the Oseberg Transport System (OTS) pipeline to the Sture terminal. A gas pipeline is tied-back to Statpipe.'),
  field('os', 'Oseberg', 8.57, 'The gas is transported via the Oseberg Gas Transport (OGT) pipeline and the new Heimdal bypass on the seabed to the Statpipe-system and further to continental Europe.'),
  field('va', 'Valemon', 0.71, 'Rich gas is transported through the Kvitebjørn Gas Pipeline to the Kollsnes terminal. Until mid-2023, the gas was exported to Heimdal.'),
  field('xx', 'Example', 9, 'Until 2020, the gas was sent to the Kollsnes terminal.'),
  field('no', 'No text', 1, undefined),
];

test('the fields that send oil or gas to a plant, largest first', () => {
  const feeds = plantFeeds(FIELDS);
  assert.deepEqual(feeds.get(NYHAMNA), ['ol', 'ah', 'dv'], 'not Heidrun: only Dvalin’s gas goes there; not Irpa, which has not started');
  assert.deepEqual(feeds.get(KOLLSNES), ['va'], 'not what was sent there earlier');
});

test('the Åsgard Transport System ends at Kårstø, and Brage is added by hand', () => {
  assert.deepEqual(plantFeeds(FIELDS).get(KARSTO), ['he', 'no-field-43651', 'fe'], 'not Oseberg, whose gas passes by, nor Veslefrikk, which is shut down');
});

test('the oil terminals: Sture and Mongstad', () => {
  const feeds = plantFeeds([
    field('gr', 'Bestla', 1, 'The oil is transported further through the Oseberg Transport System (OTS) pipeline to the Sture terminal.'),
    field('js', 'Johan Sverdrup', 38, 'Stabilised oil is exported from the riser platform through a new oil export pipeline that is connected to existing underground storage caverns at the Mongstad terminal.'),
  ]);
  assert.deepEqual([feeds.get('no-facility-286253'), feeds.get('no-facility-286701')], [['gr'], ['js']]);
});

test('no texts, no lists', () => {
  assert.equal(plantFeeds([]).size, 0);
});
