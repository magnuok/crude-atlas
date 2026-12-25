import test from 'node:test';
import assert from 'node:assert/strict';
import { HISTORY_EVENTS } from '../src/config/historyEvents.ts';
import { OPENING_YEAR, figuresYear, nextStep, playPatch, timelineEnd } from '../src/lib/timelineCore.ts';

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

const EVENTS = [{ id: 'a', year: 1900 }, { id: 'b', year: 1902 }, { id: 'c', year: 1902 }, { id: 'd', year: 1902 }];

test('the timeline runs to its latest event when that is after the last figures', () => {
  assert.equal(timelineEnd(2024, [{ year: 1900 }, { year: 2026 }]), 2026);
  assert.equal(timelineEnd(2024, [{ year: 1900 }, { year: 2022 }]), 2024);
});

test('years after the last figures show the figures of the last year', () => {
  assert.equal(figuresYear(2026, 2024), 2024);
  assert.equal(figuresYear(2024, 2024), 2024);
  assert.equal(figuresYear(1973, 2024), 1973);
});

test('Play goes a year on, to its first event if it has one', () => {
  assert.deepEqual(nextStep({ year: 1900, eventId: 'a' }, 1905, EVENTS), { year: 1901, event: null });
  assert.deepEqual(nextStep({ year: 1901, eventId: null }, 1905, EVENTS), { year: 1902, event: EVENTS[1] });
});

test('Play stops at every event of a year before it goes on', () => {
  assert.deepEqual(nextStep({ year: 1902, eventId: 'b' }, 1905, EVENTS), { year: 1902, event: EVENTS[2] });
  assert.deepEqual(nextStep({ year: 1902, eventId: 'c' }, 1905, EVENTS), { year: 1902, event: EVENTS[3] });
  assert.deepEqual(nextStep({ year: 1902, eventId: 'd' }, 1905, EVENTS), { year: 1903, event: null });
});

test('Play ends after the last event of the last year', () => {
  assert.deepEqual(nextStep({ year: 1902, eventId: 'c' }, 1902, EVENTS), { year: 1902, event: EVENTS[3] });
  assert.equal(nextStep({ year: 1902, eventId: 'd' }, 1902, EVENTS), null);
  assert.equal(nextStep({ year: 1905, eventId: null }, 1905, EVENTS), null);
});

test('the whole story: Play shows every event once, in order, and ends with the closure of the Strait of Hormuz', () => {
  const to = timelineEnd(2024, HISTORY_EVENTS);
  const shown = [HISTORY_EVENTS[0].id]; // on the card before the first step
  let at = { year: HISTORY_EVENTS[0].year, eventId: null };
  for (let s; (s = nextStep(at, to, HISTORY_EVENTS)); at = { year: s.year, eventId: s.event?.id ?? null }) if (s.event) shown.push(s.event.id);
  assert.deepEqual(shown, HISTORY_EVENTS.map((e) => e.id));
  assert.equal(shown.at(-1), 'hormuz-2026');
});
