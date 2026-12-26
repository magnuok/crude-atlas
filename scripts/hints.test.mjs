import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeHint } from '../src/lib/hintCore.ts';
import { HINTS, hint } from '../src/lib/glossary.ts';
import { LENSES, TOGGLES } from '../shared/lensCore.ts';
import { metricsFor } from '../shared/placeCore.ts';
import { SHORTCUTS } from '../src/lib/shortcutsCore.ts';
import { FACILITY_LABELS } from '../src/config/colors.ts';

const screen = { width: 1000, height: 600 };
const card = { width: 260, height: 100 };
const box = (left, top, width = 80, height = 30) => ({ left, top, width, height });

test('a hint opens below its element, centred on it', () => {
  assert.deepEqual(placeHint(box(400, 50), card, screen, 'below'), { left: 310, top: 88 });
});

test('a hint keeps within the screen: shifted at the sides, above when there is no room below', () => {
  assert.equal(placeHint(box(10, 50), card, screen, 'below').left, 8);
  assert.equal(placeHint(box(950, 50), card, screen, 'below').left, 1000 - 260 - 8);
  assert.equal(placeHint(box(400, 560), card, screen, 'below').top, 560 - 100 - 8);
});

test('beside the left menu and the Layers panel; on the other side when there is no room', () => {
  assert.deepEqual(placeHint(box(0, 100, 72, 60), card, screen, 'right'), { left: 80, top: 80 });
  assert.equal(placeHint(box(900, 100), card, screen, 'right').left, 900 - 260 - 8);
  assert.equal(placeHint(box(700, 100, 290), card, screen, 'left').left, 700 - 260 - 8);
  assert.equal(placeHint(box(0, 580, 72, 20), card, screen, 'right').top, 600 - 100 - 8);
});

test('on a screen narrower than the card it starts at the left edge', () => {
  assert.equal(placeHint(box(100, 50), card, { width: 240, height: 600 }, 'right').left, 8);
});

test('everything the menus offer is explained', () => {
  const keys = [
    ...LENSES.map((l) => `view-${l.id}`),
    ...['explore', 'companies', 'mine', 'nearby', 'more', 'settings', 'tour', 'insights'].map((t) => `menu-${t}`),
    ...TOGGLES.map((t) => `layer-${t}`),
    ...metricsFor('c:NO', [{ region: 'no' }]),
    'kboed', 'msm3', 'condensate', 'processing',
  ];
  for (const k of keys) assert.ok(HINTS[k], k);
  for (const k of Object.keys(HINTS).filter((x) => x.startsWith('facility-'))) assert.ok(FACILITY_LABELS[k.slice(9)], `${k} is a facility of the legend`);
});

test('Equity and Operated are told apart by the same field', () => {
  assert.match(HINTS.equity12.example, /100 kboe\/d.*→ 40$/);
  assert.match(HINTS.operated12.example, /same field.*→ 100$/);
});

test('hints are in the words of the interface, and short', () => {
  for (const [k, h] of Object.entries(HINTS)) {
    assert.doesNotMatch(`${h.title} ${h.text}`, /\blens|∝|\bMine\b/, k);
    assert.ok(h.text.length <= 190, `${k}: ${h.text.length} characters`);
  }
});

test('a shortcut named in a hint is the real one', () => {
  for (const h of Object.values(HINTS)) if (h.key) assert.ok(SHORTCUTS.some((s) => s.keys === h.key), h.title);
  assert.equal(HINTS['menu-companies'].key, 'C');
});

test('an element gets its key, the text for screen readers and an optional note', () => {
  const a = hint('equity12', { note: 'Yearly figures.' });
  assert.equal(a['data-hint'], 'equity12');
  assert.equal(a['data-hint-note'], 'Yearly figures.');
  assert.equal(a['aria-description'], `${HINTS.equity12.text} ${HINTS.equity12.example} Yearly figures.`);
  assert.equal('data-hint-note' in hint('kboed'), false);
});
