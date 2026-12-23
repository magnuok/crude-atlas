import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHORTCUTS, shortcutAction } from '../src/lib/shortcutsCore.ts';

test('one key per action', () => {
  assert.equal(shortcutAction({ key: '/' }), 'search');
  assert.equal(shortcutAction({ key: 'e' }), 'explore');
  assert.equal(shortcutAction({ key: 'E' }), 'explore');
  assert.equal(shortcutAction({ key: 'c' }), 'companies');
  assert.equal(shortcutAction({ key: 'm' }), 'mine');
  assert.equal(shortcutAction({ key: 'f' }), 'full');
  assert.equal(shortcutAction({ key: 'l' }), 'layers');
  assert.equal(shortcutAction({ key: 't' }), 'tour');
  assert.equal(shortcutAction({ key: '?' }), 'help');
});

test('nothing while typing, with a modifier, or for other keys', () => {
  assert.equal(shortcutAction({ key: 'e', inField: true }), null);
  assert.equal(shortcutAction({ key: '/', inField: true }), null);
  assert.equal(shortcutAction({ key: 'e', ctrlKey: true }), null);
  assert.equal(shortcutAction({ key: 'e', metaKey: true }), null);
  assert.equal(shortcutAction({ key: 'e', altKey: true }), null);
  assert.equal(shortcutAction({ key: 'x' }), null);
});

test('the list names every action once', () => {
  const actions = SHORTCUTS.map((s) => s.action);
  assert.deepEqual([...new Set(actions)].sort(), ['companies', 'explore', 'full', 'help', 'layers', 'mine', 'search', 'tour']);
  assert.equal(actions.length, 8);
});

test('the list calls the tab what the menu calls it', () => {
  assert.equal(SHORTCUTS.find((s) => s.action === 'mine').label, 'Saved, and near me');
});
