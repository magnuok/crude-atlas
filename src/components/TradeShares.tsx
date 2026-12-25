import type { ReactNode } from 'react';
import { pct } from '../lib/format';
import { MAIN_FLOWS, shares, volumeText, type TradeEnd, type TradeGroup } from '../lib/tradeCore.ts';
import type { TradeFile, WorldFuel } from '../types';
import { flowClass, flowProps, type FlowLight } from './flowLight';

const NAMED = 6;
const LABEL = { oil: 'Oil', gas: 'Gas', LNG: 'LNG' } as const;

/** How a country's purchases and sales are divided between its partners: a bar of 100 % and a list per fuel, never oil and gas in one. */
export default function TradeShares({ trade, code, fuel, flows, all, colors, light, name }: {
  trade: TradeFile;
  /** ISO3 */
  code: string;
  fuel: WorldFuel;
  /** how many flows the country has: with few of them all are named */
  flows: number;
  all: boolean;
  colors: Record<TradeGroup, string>;
  light: FlowLight;
  name: (end: TradeEnd) => ReactNode;
}) {
  const groups = (['oil', 'gas'] as const).filter((g) => fuel === 'total' || fuel === g);
  const block = (side: 'buys' | 'sells', group: TradeGroup) => {
    const s = shares(trade, code, group, side);
    if (!s) return null;
    // "1 other" would only hide its name
    const named = all || flows <= MAIN_FLOWS || s.rows.length <= NAMED + 1 ? s.rows : s.rows.slice(0, NAMED);
    const rest = s.rows.slice(named.length);
    const restShare = rest.reduce((q, r) => q + r.share, 0);
    return (
      <div key={group} className="share-block">
        <h4>{LABEL[s.what]} <span className="muted">{volumeText({ value: s.total, unit: s.unit })} a year</span></h4>
        <div className="share-split" aria-hidden="true">
          {named.map((r) => <i key={r.arc.id} {...flowProps(light, r.arc.id)} className={`${r.sum ? 'sum' : ''}${flowClass(light, r.arc.id)}`} style={{ flexGrow: r.share, background: colors[group] }} />)}
          {rest.length > 0 && <i className={`sum${light.pinned ? ' dim' : ''}`} style={{ flexGrow: restShare, background: colors[group] }} />}
        </div>
        <ol className="country-rank">
          {named.map((r) => (
            <li key={r.arc.id} {...flowProps(light, r.arc.id)} className={`share-row${flowClass(light, r.arc.id)}`}>
              <span>{name(side === 'buys' ? r.arc.from : r.arc.to)}{r.sum && <span className="muted share-sum"> several countries</span>}</span>
              <button type="button" className="flow-keep" aria-pressed={light.pinned === r.arc.id}>{volumeText(r.arc)}</button>
              <b>{pct(r.share)}</b>
            </li>
          ))}
          {rest.length > 0 && (
            <li className={`share-row rest${light.pinned ? ' dim' : ''}`}>
              <span>{rest.length} others</span>
              <span className="muted">{volumeText({ value: rest.reduce((q, r) => q + r.arc.value, 0), unit: s.unit })}</span>
              <b>{pct(restShare)}</b>
            </li>
          )}
        </ol>
      </div>
    );
  };
  return (
    <div className="trade-shares">
      {(['buys', 'sells'] as const).map((side) => {
        const blocks = groups.map((g) => block(side, g)).filter(Boolean);
        return blocks.length > 0 && <div key={side}><div className="kicker">{side === 'buys' ? 'Buys from' : 'Sells to'}</div>{blocks}</div>;
      })}
    </div>
  );
}
