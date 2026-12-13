import assert from 'node:assert/strict';
import test from 'node:test';
import { last12, latestAnnual, volumes } from './eiaCore.mjs';

const s = (series_id, name, data) => ({ series_id, name, data });
const months = (to, n, v) => {
  const out = [];
  let [y, m] = to.split('-').map(Number);
  for (let i = 0; i < n; i++) {
    out.push([`${y}${String(m).padStart(2, '0')}`, typeof v === 'function' ? v(i) : v]);
    if (--m === 0) { m = 12; y--; }
  }
  return out;
};

test('latestAnnual: the newest year with a number', () => {
  assert.deepEqual(latestAnnual([['2023', 5], ['2025', '--'], ['2024', 7]]), [2024, 7]);
  assert.equal(latestAnnual([['2024', 'NA']]), null);
});

test('last12: average of the twelve months to the newest one', () => {
  const r = last12(months('2026-08', 14, (i) => (i < 12 ? 100 : 0)));
  assert.deepEqual(r, { avg: 100, to: '2026-08' });
  // a gap within the twelve months: no average
  const gap = months('2026-08', 12, 100);
  gap[5][1] = '--';
  assert.equal(last12(gap), null);
  assert.equal(last12(months('2026-08', 11, 100)), null);
});

test('volumes: liquids (annual and 12 months), crude and dry gas per area; world under WORL', () => {
  const v = volumes([
    s('INTL.53-1-WORL-TBPD.A', 'Petroleum and other liquids production, World, Annual', [['2024', 102000], ['2025', 103500]]),
    s('INTL.53-1-WORL-TBPD.M', 'Petroleum and other liquids production, World, Monthly', months('2026-08', 12, 104000)),
    s('INTL.57-1-WORL-TBPD.A', 'Crude oil including lease condensate production, World, Annual', [['2025', 84000]]),
    s('INTL.26-1-WORL-BCM.A', 'Dry natural gas production, World, Annual', [['2024', 4100]]),
    s('INTL.26-1-NOR-BCF.A', 'Dry natural gas production, Norway, Annual', [['2024', 4000]]),
    s('INTL.53-1-NOR-TBPD.A', 'Petroleum and other liquids production, Norway, Annual', [['2025', 2050]]),
  ]);
  assert.deepEqual(v.get('WORL'), { liquidsKbd: 103500, liquidsYear: 2025, liquids12Kbd: 104000, liquids12To: '2026-08', crudeKbd: 84000, crudeYear: 2025, gasBcm: 4100, gasYear: 2024 });
  const no = v.get('NOR');
  assert.equal(no.liquidsKbd, 2050);
  assert.equal(no.gasBcm, 113.267); // 4000 bcf
  assert.equal(no.liquids12Kbd, undefined);
});

test('volumes: BCM wins over BCF for the same area', () => {
  const v = volumes([
    s('INTL.26-1-QAT-BCF.A', 'Dry natural gas production, Qatar, Annual', [['2024', 6000]]),
    s('INTL.26-1-QAT-BCM.A', 'Dry natural gas production, Qatar, Annual', [['2024', 170]]),
  ]);
  assert.equal(v.get('QAT').gasBcm, 170);
});

test('volumes: a series whose name is not what the id should mean is left out', () => {
  const v = volumes([
    s('INTL.53-1-NOR-TBPD.A', 'Refinery processing gain, Norway, Annual', [['2025', 10]]),
    s('INTL.53-2-NOR-TBPD.A', 'Total petroleum and other liquids consumption, Norway, Annual', [['2025', 200]]),
  ]);
  assert.equal(v.get('NOR'), undefined);
});

test('volumes: crude, NGL and other liquids (55-1) is not the crude figure', () => {
  const v = volumes([s('INTL.55-1-NOR-TBPD.A', 'Crude oil, NGPL, and other liquids production, Norway, Annual', [['2025', 2000]])]);
  assert.equal(v.get('NOR'), undefined);
});
