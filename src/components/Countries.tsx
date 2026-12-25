import { useEffect, useMemo, useState, type ReactNode } from 'react';
import ListHead from './ListHead';
import { fmt, pct } from '../lib/format';
import { loadTrade } from '../lib/data';
import { keepTrying } from '../lib/loadCore.ts';
import { countryBalance, countryValue, countryYear } from '../lib/energy';
import { onlyLng, regionOf, regionTotals, shareHeadline, toMtoe, topPair, tradeArcs, tradeRegion, unlisted, type TradeRegionId, type TradeScope } from '../lib/tradeCore.ts';
import type { CountriesFile, CountryEmissionsFile, CountryEnergy, TradeFile, WorldFuel, WorldLayers } from '../types';
import WorldControls from './WorldControls';
import { FlowSection } from './TradeFlows';
import type { FlowLight } from './flowLight';
import ByInput from './ByInput';
import { EmissionsBlock } from './CountryEmissions';

type RankBy = 'production' | 'consumption' | 'exporters' | 'importers';

const FUELS: { id: WorldFuel; label: string }[] = [
  { id: 'oil', label: 'Oil' },
  { id: 'gas', label: 'Gas' },
  { id: 'total', label: 'Oil + gas' },
];
const FUEL_LABEL: Record<WorldFuel, string> = { oil: 'Oil', gas: 'Gas', total: 'Oil + gas' };
const RANKS: { id: RankBy; label: string }[] = [
  { id: 'production', label: 'Producers' },
  { id: 'consumption', label: 'Consumers' },
  { id: 'exporters', label: 'Net exporters' },
  { id: 'importers', label: 'Net importers' },
];

function rankValue(country: CountryEnergy, fuel: WorldFuel, rankBy: RankBy) {
  if (rankBy === 'production' || rankBy === 'consumption') return countryValue(country, fuel, rankBy);
  const net = countryBalance(country, fuel);
  if (net == null) return undefined;
  return rankBy === 'exporters' ? net : -net;
}

interface Props {
  data: CountriesFile | null;
  error: string | null;
  /** ISO3 of the country shown in detail */
  selected: string | null;
  onSelect: (code: string) => void;
  /** the region open, or the one the open country was opened from */
  region: TradeRegionId | null;
  onRegion: (id: TradeRegionId) => void;
  /** one step up: from a country to the region it was opened from, or to the world */
  onUp: () => void;
  world: WorldLayers;
  onWorldChange: (patch: Partial<WorldLayers>) => void;
  onShowWorld: () => void;
  /** the map is dark: its flow colours */
  dark: boolean;
  /** the trade flow lit up here and on the map */
  light: FlowLight;
  /** emissions from oil and gas per country; null while loading, 'missing' when not published yet */
  emissions: CountryEmissionsFile | null | 'missing';
  /** opens them in the open country's report; absent when it has none */
  onEmissionsReport?: () => void;
}

const FUEL_WORDS: Record<WorldFuel, string> = { oil: 'oil', gas: 'gas', total: 'oil and gas' };
/** a region's name in a sentence */
const inText = (e: { id: string; name: string }) => (/^(r:)?me$/.test(e.id) ? `the ${e.name}` : e.name);

/** The page of the step that is open: a country, a region, or the world. */
export default function Countries({ data, error, selected, onSelect, region, onRegion, onUp, world, onWorldChange, onShowWorld, dark, light, emissions, onEmissionsReport }: Props) {
  const fuel = world.fuel;
  const [trade, setTrade] = useState<TradeFile | null>(null);
  useEffect(() => keepTrying(loadTrade, { done: setTrade, failed: (e) => console.error('Unable to load trade flows', e) }), []);
  if (error) return <div className="panel-body">{error}</div>;
  if (!data) return <div className="panel-body muted">Loading country energy data…</div>;

  const country = selected ? data.countries.find((c) => c.code === selected) : null;
  const fuels = (
    <div className="seg full country-fuels" role="group" aria-label="Energy type">
      {FUELS.map((item) => (
        <button key={item.id} className={fuel === item.id ? 'on' : ''} aria-pressed={fuel === item.id} onClick={() => onWorldChange({ fuel: item.id })}>
          {item.label}
        </button>
      ))}
    </div>
  );
  const flows = (scope: TradeScope) => trade && (
    <FlowSection trade={trade} fuel={fuel} scope={scope} all={world.allFlows} onAll={(allFlows) => onWorldChange({ allFlows })} onMap={world.flows} dark={dark} light={light} onCountry={onSelect} onRegion={onRegion} />
  );

  if (country) return (
    <CountryDetail
      country={country} fuel={fuel} trade={trade} data={data} fuels={fuels} flows={flows({ kind: 'country', code: country.code })}
      emissions={emissions} onEmissionsReport={onEmissionsReport}
      backTo={region ? tradeRegion(region).name : 'World'} onBack={onUp} onRegion={onRegion}
    />
  );
  if (region) {
    const r = tradeRegion(region);
    const t = trade && regionTotals(trade, fuel).get(region);
    return (
      <div className="panel-body">
        <div className="detail-head way-back"><button className="back" onClick={onUp}>‹ World</button></div>
        <div className="kicker">Region</div>
        <h2>{r.name}</h2>
        {fuels}
        {t && (
          <div className="tiles trade-tiles">
            <div className="tile"><div className="tile-v">{fmt(t.out, 0)}</div><div className="tile-l">Mtoe a year sold to other regions</div></div>
            <div className="tile"><div className="tile-v">{fmt(t.in, 0)}</div><div className="tile-l">Mtoe a year bought from them</div></div>
            <div className="tile"><div className="tile-v">{fmt(t.inside, 0)}</div><div className="tile-l">Mtoe a year traded inside</div></div>
          </div>
        )}
        {flows({ kind: 'region', id: region })}
        <CountryRanking key={region} countries={data.countries.filter((c) => regionOf(c.code) === region)} title={`Countries in ${inText(r)}`} fuel={fuel} onSelect={onSelect} />
        <Sources data={data} trade={trade} />
      </div>
    );
  }

  const top = trade && topPair(tradeArcs(trade, fuel, { kind: 'world' }));
  return (
    <div className="panel-body">
      <div className="kicker">Who sells to whom</div>
      <h2>{top ? `${pct(top.share)} of the ${FUEL_WORDS[fuel]} traded between regions goes from ${inText(top.from)} to ${inText(top.to)}` : 'Who produces, who buys?'}</h2>
      {fuels}
      {flows({ kind: 'world' })}
      <CountryRanking countries={data.countries} title="Countries" fuel={fuel} onSelect={onSelect} />
      <div className="world-card">
        <div className="kicker">On the map</div>
        <WorldControls world={world} onChange={onWorldChange} onShowWorld={onShowWorld} dark={dark} />
        <p className="small muted keep-infra">Fields, platforms or ships on top: Layers → Also show.</p>
      </div>
      <Sources data={data} trade={trade} />
    </div>
  );
}

/** Production and consumption side by side, on one scale; ranked by either, or by the difference. */
function CountryRanking({ countries, title, fuel, onSelect }: { countries: CountryEnergy[]; title: string; fuel: WorldFuel; onSelect: (code: string) => void }) {
  const [rankBy, setRankBy] = useState<RankBy>('production');
  const ranked = useMemo(
    () =>
      countries
        .filter((country) => (rankValue(country, fuel, rankBy) ?? 0) > 0)
        .sort((a, b) => (rankValue(b, fuel, rankBy) ?? 0) - (rankValue(a, fuel, rankBy) ?? 0))
        .slice(0, 20),
    [countries, fuel, rankBy],
  );
  const max = Math.max(...ranked.flatMap((c) => [countryValue(c, fuel, 'production') ?? 0, countryValue(c, fuel, 'consumption') ?? 0]), 1);
  return (
    <>
      <ListHead title={title} note="Mtoe a year" />
      <div className="seg full country-rank-toggle" role="group" aria-label="Rank countries by">
        {RANKS.map((r) => (
          <button key={r.id} className={rankBy === r.id ? 'on' : ''} aria-pressed={rankBy === r.id} onClick={() => setRankBy(r.id)}>{r.label}</button>
        ))}
      </div>
      {ranked.length ? (
        <>
          <div className="country-heading"><span>Country</span><span>Production</span><span>Consumption</span></div>
          <ol className="list whole country-rank">
            {ranked.map((c) => (
              <li key={c.code}>
                <button className="country-row" title={`${c.name} · ${yearsText(c, fuel)}`} onClick={() => onSelect(c.code)}>
                  <span className="country-name">{c.name}</span>
                  <EnergyBars country={c} fuel={fuel} max={max} />
                </button>
              </li>
            ))}
          </ol>
          <p className="small muted right">Latest year per country · <ByInput mouse="click" touch="tap" /> a country for its trade</p>
        </>
      ) : <p className="small muted">None here.</p>}
    </>
  );
}

const yearsText = (c: CountryEnergy, fuel: WorldFuel) => `production ${countryYear(c, fuel, 'production') || 'n/a'} · consumption ${countryYear(c, fuel, 'consumption') || 'n/a'}`;
const mtoe = (twh: number | undefined) => (twh == null ? '–' : fmt(toMtoe(twh), toMtoe(twh) < 10 ? 1 : 0));

function EnergyBars({ country, fuel, max }: { country: CountryEnergy; fuel: WorldFuel; max: number }) {
  const production = countryValue(country, fuel, 'production'), consumption = countryValue(country, fuel, 'consumption');
  return (
    <>
      <span className="country-value">
        <i className="country-bar"><i style={{ width: `${((production ?? 0) / max) * 100}%` }} /></i>
        <b>{mtoe(production)}</b>
      </span>
      <span className="country-value">
        <i className="country-bar consumption"><i style={{ width: `${((consumption ?? 0) / max) * 100}%` }} /></i>
        <b>{mtoe(consumption)}</b>
      </span>
    </>
  );
}

/** " 2026" from a source text that names the Statistical Review edition, else "" */
const edition = (source: string) => {
  const y = source.match(/World Energy\s*\(?(20\d\d)\)?/)?.[1];
  return y ? ` ${y}` : '';
};

function Sources({ data, trade }: { data: CountriesFile; trade: TradeFile | null }) {
  return (
    <div className="source small muted">
      <p>
        <b>How to read it.</b> Mtoe = million tonnes of oil equivalent, the unit that makes oil and gas comparable: 1 Mt of oil is 1 Mtoe, 1 bcm (billion m³) of gas 0.86.
        Production and consumption are the latest year of each country. {trade?.note}
      </p>
      <p>
        Production and consumption – source: <a href={data.sourceUrl} target="_blank" rel="noreferrer">U.S. Energy Information Administration, International Energy Statistics</a> (public domain).
        {trade && (
          <> Trade flows – source: <a href={trade.sourceUrl} target="_blank" rel="noreferrer">Energy Institute Statistical Review of World Energy{edition(trade.source)}</a> (oil {trade.years.oil}, gas {trade.years.gas}).</>
        )}
      </p>
    </div>
  );
}

function CountryDetail({ country, emissions, onEmissionsReport, fuel, trade, data, fuels, flows, backTo, onBack, onRegion }: {
  country: CountryEnergy;
  emissions: Props['emissions'];
  onEmissionsReport?: () => void;
  fuel: WorldFuel;
  trade: TradeFile | null;
  data: CountriesFile;
  /** the oil / gas switch */
  fuels: ReactNode;
  /** its trade flows */
  flows: ReactNode;
  backTo: string;
  onBack: () => void;
  onRegion: (id: TradeRegionId) => void;
}) {
  const net = countryBalance(country, fuel);
  const missing = trade ? unlisted(trade, country, fuel) : [];
  const regionId = regionOf(country.code);
  const home = regionId && tradeRegion(regionId);
  const max = Math.max(countryValue(country, 'total', 'production') ?? 0, countryValue(country, 'total', 'consumption') ?? 0, 1);

  return (
    <div className="panel-body">
      <div className="detail-head way-back">
        <button className="back" onClick={onBack}>‹ {backTo}</button>
      </div>
      <div className="kicker">Country</div>
      <h2>{(trade && shareHeadline(trade, country, fuel)) ?? country.name}</h2>
      {net != null && (
        <div className="badges">
          <span className={`badge ${net >= 0 ? 'exporter' : 'importer'}`}>
            {FUEL_LABEL[fuel]}: net {net >= 0 ? 'exporter' : 'importer'} · {mtoe(Math.abs(net))} Mtoe a year
          </span>
        </div>
      )}
      {fuels}

      <div className="country-heading">
        <span></span>
        <span>Production</span>
        <span>Consumption</span>
      </div>
      <ol className="list static country-rank">
        {(['oil', 'gas', 'total'] as WorldFuel[]).map((f) => (
          <li key={f} className={`country-row${f === fuel ? ' on' : ''}`} title={yearsText(country, f)}>
            <span className="country-name">{FUEL_LABEL[f]}</span>
            <EnergyBars country={country} fuel={f} max={max} />
          </li>
        ))}
      </ol>
      <p className="small muted right">Mtoe a year · latest available year</p>

      {missing.length > 0 && home && (
        <p className="small trade-note">
          The source does not list {country.name}’s {missing.join(' and ')} trade on its own: it is counted within {inText(home)}.{' '}
          <button className="link-btn inline" onClick={() => onRegion(home.id)}>Flows of {inText(home)} ›</button>
        </p>
      )}
      {trade && home && onlyLng(trade, country.code, fuel) && (
        <p className="small trade-note">
          Of {country.name}’s gas the source lists only what comes by ship (LNG). Gas by pipeline is counted within {inText(home)}.
          {!missing.length && <> <button className="link-btn inline" onClick={() => onRegion(home.id)}>Flows of {inText(home)} ›</button></>}
        </p>
      )}
      {flows}

      <EmissionsBlock file={emissions} code={country.code} fuel={fuel} onReport={onEmissionsReport} />
      <Sources data={data} trade={trade} />
    </div>
  );
}
