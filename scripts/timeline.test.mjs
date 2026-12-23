import test from 'node:test';
import assert from 'node:assert/strict';
import { HISTORY_EVENTS } from '../src/config/historyEvents.ts';
import { OPENING_YEAR, playPatch } from '../src/lib/timelineCore.ts';

test('History opens on a year with a story of its own, after the figures begin (oil and gas: 1900)', () => {
  assert.ok(OPENING_YEAR >= 1900);
  assert.ok(HISTORY_EVENTS.some((e) => e.year === OPENING_YEAR));
});

test('Play on the opening year tells the story from the first wells', () => {
  assert.deepEqual(playPatch({ year: 1973, playing: false, opening: true }, 1846, 2025), { playing: true, year: 1846, eventId: null, opening: false });
});

test('Play on a year the user chose, or after a pause, goes on from there', () => {
  assert.deepEqual(playPatch({ year: 1973, playing: false, opening: false }, 1846, 2025), { playing: true, opening: false });
});

test('Play at the end starts over; pause only pauses', () => {
  assert.equal(playPatch({ year: 2025, playing: false, opening: false }, 1846, 2025).year, 1846);
  assert.deepEqual(playPatch({ year: 2025, playing: true, opening: false }, 1846, 2025), { playing: false });
});
