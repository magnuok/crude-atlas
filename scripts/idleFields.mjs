/**
 * Fields Global Energy Monitor has an estimate for but does not list as operating: mothballed, abandoned, turned into a
 * gas store, or not started yet ("discovered", "in-development"). GEM keeps the last figure it had – Libya's Bahi from
 * 1982 – and for some it is no production at all but a plan (Loran-1) or a well test (Longkou 7-1). Such an estimate is
 * shown on the field's page and counts nowhere, unless the field is in PRODUCES. Production reported to an authority
 * always counts, whatever GEM's status says.
 *
 * scripts/check-data.mjs reports a large recent estimate that is left out and in neither list. Look the field up, then
 * add it to PRODUCES (it does produce) or IDLE_REVIEWED (it does not), with what says so.
 */
const IDLE = /mothball|idle|shut|abandon|retired|cancel|decommission|storage|discover|develop|explor|proposed|construct/i;

/** Does GEM's status say that the field does not produce? No status is no statement. */
export const isIdle = (status) => IDLE.test(status ?? '');

/** Not operating in GEM, but producing. */
export const PRODUCES = {
  'me-field-shah': 'back in operation after the drone attack of March 2026; Occidental’s share was 94 kboe/d in the third quarter of 2026',
  'cis-field-lodochnoye': 'Rosneft has produced oil there since 2017',
  'cis-field-salmanovskoye': 'feeds Arctic LNG 2, which has shipped cargoes since August 2025',
  'asia-field-benchamas': 'stopped from March to September 2023 after an accident on its storage ship, back since',
  'me-field-alif': 'SAFER restarted its block in 2019; Yemen’s oil as the EIA reports it stands here, the only field with an estimate',
  'au-field-pyrenees': 'Woodside’s Pyrenees FPSO; stopped by a cyclone early in 2026 and reconnected',
  'me-field-swara-tika': 'the Sarsang block restarted in August 2026 after the attacks of the spring, at first below its earlier level',
  'me-field-east-swara-tika': 'the Sarsang block restarted in August 2026, as Swara Tika',
  'me-field-simrit': 'Hunt Oil’s Ain Sifni: about 12 500 barrels a day in 2025, and back with Kurdistan’s other fields in July 2026',
  'af-field-belema': 'OML 25 restarted in January 2026 after years shut, about 30 000 barrels a day according to Renaissance',
  'sa-field-confluencia-norte': 'Phoenix Global Resources’ shale oil, producing since 2024',
  'sa-field-los-toldos-ii-este': 'Tecpetrol’s shale oil: 20 producing wells in 2026',
};

/** Not operating in GEM, and looked up: rightly left out. */
export const IDLE_REVIEWED = {
  'sa-field-loran-1-gas-phase': 'never developed: the first licence for producing it is from 2026',
  'asia-field-longkou-7-1': 'the figure is the test of the discovery well in 2024',
};

/** Is the field's estimate left out of every total? */
export const leftOut = (id, status) => isIdle(status) && !(id in PRODUCES);
