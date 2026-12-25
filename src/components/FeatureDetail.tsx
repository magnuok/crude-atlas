import { useEffect, useState, type ReactNode } from 'react';
import Charts from './Charts';
import ChartTable from './ChartTable';
import { extraSource } from '../lib/extras';
import { EMISSION_COLOR, FACILITY_COLORS, FACILITY_LABELS, FLARE_COLOR, HC_COLORS, HC_FALLBACK, HC_LABELS, PIPE_COLORS, mediumLabel } from '../config/colors';
import { regionById } from '../config/regions';
import { loadFieldDetail } from '../lib/data';
import { keepTrying } from '../lib/loadCore.ts';
import { fmt, msm3ToKboed, nice, niceName, niceOperator } from '../lib/format';
import { reportedNote } from '../lib/countryEmissions.ts';
import StorageYears, { type StorageProject } from './StorageYears';
import { STORAGE_COLOR, longDate, storageMonths, storageTitle } from '../../shared/storageCore.ts';
import type { BaseProps, CountryEmissionsFile, FieldDetail } from '../types';
import ProductionChart from './ProductionChart';
import Gallery from './Gallery';
import { iconDataUrl } from '../map/icons';
import { companySlug } from '../lib/data';
import { mapAppLinks, representativePoint } from '../lib/nearby';
import { dataErrorLink } from '../lib/feedback';
import ListHead from './ListHead';
import RowButton from './RowButton';
import { productionField } from '../../shared/facilityField.ts';
import RefineryRuns, { type Runs } from './RefineryRuns';
import SiteCo2, { SiteCo2Full } from './SiteCo2';
import { SITE_SOURCE, type Co2, type SiteEmission } from '../../shared/siteEmissionsCore.ts';

interface Props {
  /** label of the back button (the tab the detail was opened from) */
  backLabel?: string;
  props: BaseProps;
  region: string;
  /** all loaded features by id, used for cross links */
  index: Map<string, GeoJSON.Feature>;
  onPick: (id: string) => void;
  onPickCompany: (id: string) => void;
  onClose: () => void;
  /** back to the object on the map; undefined when its position is not known */
  onShow?: () => void;
  /** emissions per country, for the fact box of a Climate TRACE basin */
  emissions?: CountryEmissionsFile | null | 'missing';
  /** ☆ in the head (Mine) */
  star?: ReactNode;
  /** a wide panel or a full page: larger charts (the two columns are CSS) */
  wide?: boolean;
}

const KIND_LABEL: Record<string, string> = {
  field: 'Field',
  discovery: 'Discovery',
  facility: 'Facility',
  pipeline: 'Pipeline',
  wellbore: 'Wellbore',
  licence: 'Production licence',
  flare: 'Gas flaring site',
  emission: 'Greenhouse-gas emissions',
  storage: 'CO₂ storage',
};

export default function FeatureDetail({ props: p, region, index, onPick, onPickCompany, onClose, onShow, backLabel = 'Overview', star, wide = false, emissions }: Props) {
  const color =
    p.kind === 'facility'
      ? FACILITY_COLORS[String(p.category)] ?? FACILITY_COLORS.other
      : p.kind === 'flare'
        ? FLARE_COLOR
      : p.kind === 'emission'
        ? EMISSION_COLOR
      : p.kind === 'storage'
        ? STORAGE_COLOR
      : p.kind === 'pipeline'
        ? PIPE_COLORS[String(p.medium)] ?? '#cbd5e1'
        : HC_COLORS[String(p.hc)] ?? HC_FALLBACK;

  /** these name their source themselves, beside the figures */
  const ownSource = p.kind === 'storage' || p.src === SITE_SOURCE || p.reported != null;

  return (
    <div className="panel-body">
      <div className="detail-head">
        <button className="back" onClick={onClose} aria-label={`Back to ${backLabel.toLowerCase()}`}>← {backLabel}</button>
        {star}
      </div>
      <div className="kicker">
        {p.kind === 'facility' ? (
          <img className="kicker-icon" src={iconDataUrl(String(p.category), Boolean(p.processing))} alt="" />
        ) : (
          <i className="dot" style={{ background: color }} />
        )}
        {KIND_LABEL[p.kind]}
        {p.country ? ` · ${p.country}` : ''}
        {onShow && <button className="link-btn small kicker-show" onClick={onShow}>Show on map</button>}
      </div>
      <h2>{p.kind === 'storage' ? storageTitle(p) : niceName(p.name)}</h2>
      <div className="badges">
        {p.status ? <Badge>{nice(p.status)}</Badge> : null}
        {p.phase ? <Badge>{nice(p.phase)}</Badge> : null}
        {p.hc ? <Badge color={color}>{HC_LABELS[String(p.hc)] ?? nice(p.hc)}</Badge> : null}
        {p.type ? <Badge>{nice(p.type)}</Badge> : null}
        {p.kind === 'storage' ? <Badge color={color}>{String(p.stage)}</Badge> : null}
        {p.medium ? <Badge color={color}>{mediumLabel(String(p.medium))}</Badge> : null}
      </div>

      {p.kind === 'field' && <FieldBody wide={wide} p={p} region={region} index={index} onPick={onPick} onPickCompany={onPickCompany} />}
      {p.kind === 'facility' && <FacilityBody p={p} region={region} index={index} onPick={onPick} />}
      {p.kind === 'discovery' && <DiscoveryBody p={p} region={region} index={index} onPick={onPick} />}
      {p.kind === 'pipeline' && <PipelineBody p={p} />}
      {p.kind === 'wellbore' && <WellboreBody p={p} />}
      {p.kind === 'licence' && <LicenceBody p={p} />}
      {p.kind === 'flare' && <FlareBody p={p} />}
      {p.kind === 'emission' && (p.reported == null ? <EmissionBody p={p} emissions={emissions} /> : <SiteBody p={p} index={index} onPick={onPick} />)}
      {p.kind === 'storage' && <StorageBody p={p} onPick={onPick} />}
      {!ownSource && <SourceNote src={p.src} />}

      <OpenInMaps p={p} geometry={index.get(p.id)?.geometry} />

      {p.url && !ownSource ? (
        <p className="small">
          <a href={String(p.url)} target="_blank" rel="noreferrer">Open fact page at the source ↗</a>
        </p>
      ) : null}
      <p className="small muted">
        Something wrong or missing? <a href={dataErrorLink(p.name, KIND_LABEL[p.kind] ?? p.kind, p.id)}>Report a data error</a>
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------

/** Facilities on land can be driven to; everything else is shown as a place (satellite view in Apple Maps). */
const DRIVABLE = new Set(['onshore', 'landfall']);

function OpenInMaps({ p, geometry }: { p: BaseProps; geometry?: GeoJSON.Geometry }) {
  const point = representativePoint(geometry);
  if (!point) return null;
  const directions = p.kind === 'facility' && DRIVABLE.has(String(p.category));
  const links = mapAppLinks(point, p.name, directions);
  return (
    <div className="open-in">
      <span className="muted small">{directions ? 'Directions' : 'Open in'}</span>
      <a className="btn small" href={links.google} target="_blank" rel="noreferrer">Google Maps ↗</a>
      <a className="btn small" href={links.apple} target="_blank" rel="noreferrer">Apple Maps ↗</a>
    </div>
  );
}

/** facilities listed under a field before "Show all" */
const FACILITIES_SHOWN = 8;

function FieldBody({ p, region, index, onPick, onPickCompany, wide }: { wide: boolean; p: BaseProps; region: string; index: Props['index']; onPick: Props['onPick']; onPickCompany: Props['onPickCompany'] }) {
  const [d, setD] = useState<FieldDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [allFacilities, setAllFacilities] = useState(false);
  useEffect(() => {
    setD(null);
    setErr(null);
    setAllFacilities(false);
    const id = p.npdid;
    if (id) return keepTrying(() => loadFieldDetail(region, id), { done: setD, failed: (_, again) => setErr(`Could not load details.${again ? ' Trying again …' : ''}`) });
  }, [p.npdid, region]);

  const facilities = [...index.values()]
    .filter((f) => f.properties?.kind === 'facility' && f.properties.belongsToNpdid === p.npdid)
    .map((f) => f.properties as BaseProps)
    .sort((a, b) => Number(b.active) - Number(a.active) || Number(b.surface) - Number(a.surface) || a.name.localeCompare(b.name));

  const oe12 = Number(p.oe12 ?? 0);
  const source = regionById(region).sourceShort ?? 'source';
  return (
    <div className="cols">
      <div>
      <Gallery
        key={p.id}
        names={[`${niceName(p.name)}`, ...facilities.filter((f) => f.surface && f.active).slice(0, 3).map((f) => niceName(f.name))]}
        extra={(d?.images ?? []).map((im) => ({ url: im.url, thumb: im.thumb, title: im.title, credit: source }))}
        extraCredit={source}
      />
      <div className="tiles">
        <Tile v={oe12 > 0 ? fmt(msm3ToKboed(oe12, 365), 1) : '–'} l="kboe/d (last 12 mo)" big />
        <Tile v={fmt(p.remainingOe, 1)} l="MSm³ o.e. remaining" />
        <Tile v={fmt(p.recoverableOe, 1)} l="MSm³ o.e. recoverable" />
      </div>

      <h3>Production</h3>
      {d ? <ProductionChart series={d.production} height={wide ? 300 : 200} /> : err ? <div className="muted small">{err}</div> : <Skeleton h={200} />}
      {d?.note ? <p className="muted small">{d.note}</p> : null}
      <SiteCo2 sites={p.co2 as Co2[] | undefined} isField onPick={onPick} />
      </div>
      <div>
      <Facts
        rows={[
          ['Operator', p.operator ? niceOperator(p.operator) : null],
          ['Main area', p.area],
          ['Basin', p.basin !== p.area ? p.basin : null],
          ['State', p.state],
          ['Location', p.environment],
          ['Country', p.countryName],
          ['Position', p.locationAccuracy === 'approximate' ? 'Approximate' : p.locationAccuracy === 'unknown' ? 'Not known' : null],
          ['Status at source', p.rawStatus && p.rawStatus !== p.status ? p.rawStatus : null],
          ['Discovered', p.discoveryYear ? `${p.discoveryYear}${p.discoveryWell ? ` (well ${p.discoveryWell})` : ''}` : null],
          ['Production start', p.startYear],
          ['Water depth', p.waterDepth ? `${fmt(p.waterDepth, 0)} m` : null],
          ['Supply base', p.supplyBase],
          ['Production units', d?.installations?.length ? d.installations.join(', ') : null],
          ['Contract', d?.contract ? `${d.contract}${d.round ? ` (${d.round})` : ''}` : null],
          ['Expected investment', d?.investmentExpected ? `${fmt(d.investmentExpected.millNok, 0)} MNOK (${d.investmentExpected.fixYear} value)` : null],
        ]}
      />

      {d?.licensees?.length ? (
        <>
          <ListHead title="Licensees" />
          <ul className="list bars wrap">
            {d.licensees.map((l) => (
              <li key={l.company} onClick={() => onPickCompany(companySlug(l.company))}>
                <RowButton className="rank-name"><span className="rank-text">{l.company}</span>{l.company === p.operator ? <span className="op-badge">OP</span> : null}</RowButton>
                {l.share == null
                  ? <span className="rank-v muted no-share">share not known</span>
                  : <>
                    <span className="rank-bar"><span style={{ width: `${l.share}%`, background: 'var(--accent)' }} /></span>
                    <span className="rank-v">{fmt(l.share, 2)} %</span>
                  </>}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {d?.reserves ? <Reserves r={d.reserves} /> : null}
      {d?.reportedReserves ? <ReportedReserves r={d.reportedReserves} /> : null}

      {facilities.length ? (
        <>
          <ListHead title="Facilities" note={facilities.length} action={facilities.length > FACILITIES_SHOWN ? (allFacilities ? 'Show fewer' : `Show all ${facilities.length}`) : undefined} onAction={() => setAllFacilities((v) => !v)} />
          {/* part of the panel's own scroll – a list that scrolls by itself inside it hid most of a big field's facilities */}
          <ul className="list wrap">
            {facilities.slice(0, allFacilities ? undefined : FACILITIES_SHOWN).map((f) => (
              <li key={f.id} onClick={() => onPick(f.id)} className={f.active ? '' : 'inactive'}>
                <RowButton className="rank-name">
                  <img className="list-icon" src={iconDataUrl(String(f.category), Boolean(f.processing))} alt="" />
                  <span className="rank-text">{niceName(f.name)}<span className="muted small"> · {nice(f.type)}</span></span>
                </RowButton>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {d?.description?.length ? (
        <>
          <h3>About</h3>
          {d.description.map((x) => (
            <details key={x.heading} open={/development/i.test(x.heading)}>
              <summary>{x.heading}</summary>
              <p className="small">{x.text}</p>
            </details>
          ))}
        </>
      ) : null}
      </div>
    </div>
  );
}

function Reserves({ r }: { r: NonNullable<FieldDetail['reserves']> }) {
  const rows: [string, string][] = [
    ['oil', 'Oil (MSm³)'],
    ['gas', 'Gas (GSm³)'],
    ['ngl', 'NGL (Mt)'],
    ['cond', 'Condensate (MSm³)'],
    ['oe', 'Oil eq. (MSm³ o.e.)'],
  ];
  return (
    <>
      <h3>Reserves {r.asOf ? <span className="muted small">(as of {r.asOf})</span> : null}</h3>
      <table className="table">
        <thead>
          <tr><th /><th>Recoverable</th><th>Remaining</th></tr>
        </thead>
        <tbody>
          {rows.map(([k, label]) => (
            <tr key={k}>
              <td>{label}</td>
              <td>{fmt(r.recoverable[k], 2)}</td>
              <td>{fmt(r.remaining[k], 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/** One reported figure per fuel, in the class and year of the source (GEM's GOGET workbook) – not comparable between fields. */
function ReportedReserves({ r }: { r: NonNullable<FieldDetail['reportedReserves']> }) {
  return (
    <>
      <h3>Reserves</h3>
      <table className="table">
        <tbody>
          {r.items.map((x) => (
            <tr key={`${x.fuel}-${x.unit}`}>
              <td>{x.fuel}</td>
              <td>{fmt(x.value, x.value < 10 ? 2 : x.value < 1000 ? 1 : 0)} {x.unit}</td>
              <td className="muted small">{x.label}{x.year ? `, ${x.year}` : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">{r.source}, as reported by the sources GEM cites. Reserve classes and years differ between fields.</p>
    </>
  );
}

function FacilityBody({ p, region, index, onPick }: { p: BaseProps; region: string; index: Props['index']; onPick: Props['onPick'] }) {
  const from = productionField(p, region);
  const parent = from ? (index.get(from.id)?.properties as BaseProps | undefined) : undefined;
  // most fields outside the registers have one year's total: that is a line in the list of fields, not a graph
  const graph = !!parent && !(from?.plant && !(Number(parent.oe12) > 0 && !parent.prodYear));
  const runs = p.runs as Runs | undefined;
  const [d, setD] = useState<FieldDetail | null>(null);
  useEffect(() => {
    setD(null);
    const id = parent?.npdid;
    if (graph && id) return keepTrying(() => loadFieldDetail(region, id), { done: setD });
  }, [graph, parent?.npdid, region]);

  return (
    <>
      <Gallery key={p.id} names={[niceName(p.name)]} />
      <Facts
        rows={[
          ['Category', FACILITY_LABELS[String(p.category)]],
          ['Processing', p.processing ? 'Yes – processes oil/gas on site' : null],
          ['Functions', p.functions ? nice(p.functions) : null],
          ['Operator', p.operator ? niceOperator(p.operator) : null],
          ['Belongs to', p.belongsTo ? `${niceName(p.belongsTo)} (${nice(p.belongsToKind).toLowerCase()})` : null],
          ['Pipeline system', p.system],
          ['Capacity', runs?.cap ? null : p.capacity], // the two lists differ in age: one capacity, beside the runs
          ['Products', p.commodity],
          ['Start-up', p.startup],
          ['Removed', p.removed],
          ['Design lifetime', p.designLifetime ? `${p.designLifetime} years` : null],
          ['Water depth', p.waterDepth ? `${fmt(p.waterDepth, 0)} m` : null],
          ['Fixed / moveable', nice(p.fixed)],
          ['Flaring observed', p.flaring],
          ['Nation', p.nation],
        ]}
      />
      {p.fixNote ? <p className="muted small">Corrected by Crude Atlas: {String(p.fixNote)}</p> : null}
      {p.addedFrom ? <AddedNote from={p.addedFrom as Page} place={p.placeFrom as Page} /> : null}
      {graph && parent ? (
        <>
          <h3>
            Field production: <button type="button" className="row-btn link" onClick={() => onPick(parent.id)}>{parent.name}</button>
          </h3>
          {d ? <ProductionChart series={d.production} height={160} /> : <Skeleton h={160} />}
          <p className="muted small">
            {from?.plant ? `Production is reported per field, not per plant. All of ${niceName(parent.name)}’s gas is processed here.` : 'Production is reported per field, not per facility.'}
          </p>
        </>
      ) : null}
      {Array.isArray(p.fedBy) && !(graph && from?.plant) && <FedBy key={p.id} p={p} index={index} onPick={onPick} />}
      {Array.isArray(p.fedFrom) && <FedFrom from={p.fedFrom as FeedSource[]} />}
      {runs && <RefineryRuns runs={runs} />}
      {Array.isArray(p.pipes) && <Pipelines key={`${p.id}-pipes`} ids={p.pipes as string[]} index={index} onPick={onPick} />}
      {/* what it emits comes after what it produces */}
      {runs && !p.co2 && (
        <>
          <h3>Greenhouse gases emitted</h3>
          <p className="small"><button type="button" className="row-btn link" onClick={() => onPick(runs.ghg.id)}>{fmt(runs.ghg.mt, 2)} Mt CO₂e in {runs.ghg.year}</button> (estimate)</p>
        </>
      )}
      <SiteCo2 sites={p.co2 as Co2[] | undefined} isField={false} onPick={onPick} />
    </>
  );
}

type FeedSource = { label: string; url: string };

/** Who says which fields feed a plant */
function FedFrom({ from }: { from: FeedSource[] }) {
  if (!from.length) return null;
  return (
    <p className="muted small">
      Fields according to {from.map((s, i) => <span key={s.url}>{i ? ', ' : ''}<a href={s.url} target="_blank" rel="noreferrer">{s.label}</a></span>)}.
    </p>
  );
}

/** The fields whose oil or gas a plant takes in, largest first (scripts/plantFields.mjs). */
function FedBy({ p, index, onPick }: { p: BaseProps; index: Props['index']; onPick: Props['onPick'] }) {
  const [all, setAll] = useState(false);
  const fields = (p.fedBy as string[]).map((id) => index.get(id)?.properties as BaseProps | undefined).filter((f): f is BaseProps => !!f);
  const some = fields.some((f) => Number(f.oe12) > 0), dated = fields.some((f) => Number(f.oe12) > 0 && f.prodYear);
  if (!fields.length) return null;
  return (
    <>
      <ListHead title={fields.length === 1 ? 'Field that sends oil or gas here' : 'Fields that send oil or gas here'} note={fields.length === 1 ? undefined : fields.length}
        action={fields.length > FACILITIES_SHOWN ? (all ? 'Show fewer' : `Show all ${fields.length}`) : undefined} onAction={() => setAll((v) => !v)} />
      <ul className="list wrap">
        {fields.slice(0, all ? undefined : FACILITIES_SHOWN).map((f) => (
          <li key={f.id} onClick={() => onPick(f.id)}>
            <RowButton className="rank-name"><span className="rank-text">{niceName(f.name)}{Number(f.oe12) > 0 ? <span className="muted small"> · {fmt(msm3ToKboed(Number(f.oe12), 365), 1)} kboe/d{f.prodYear ? ` in ${f.prodYear}` : ''}</span> : null}</span></RowButton>
          </li>
        ))}
      </ul>
      <p className="muted small">
        {p.fedWhole ? `All of ${niceName(fields[0].name)}’s gas is processed here.` : null}
        {some && !p.fedWhole ? `Production is reported per field, not per plant. The figures are all that each field produced in ${dated ? 'the latest year known' : 'the last 12 months'}; some of it can go elsewhere.` : null}
        {some ? null : ' No production figure found.'}
        {p.fedNote ? ` ${String(p.fedNote)}` : null}
      </p>
    </>
  );
}

/** Pipelines whose line starts or ends at a plant or terminal (scripts/plantPipelines.mjs). */
function Pipelines({ ids, index, onPick }: { ids: string[]; index: Props['index']; onPick: Props['onPick'] }) {
  const [all, setAll] = useState(false);
  const pipes = ids.map((id) => index.get(id)?.properties as BaseProps | undefined).filter((x): x is BaseProps => !!x);
  if (!pipes.length) return null;
  return (
    <>
      <ListHead title="Pipelines that start or end here" note={pipes.length}
        action={pipes.length > FACILITIES_SHOWN ? (all ? 'Show fewer' : `Show all ${pipes.length}`) : undefined} onAction={() => setAll((v) => !v)} />
      <ul className="list wrap">
        {pipes.slice(0, all ? undefined : FACILITIES_SHOWN).map((x) => (
          <li key={x.id} onClick={() => onPick(x.id)}>
            <RowButton className="rank-name"><span className="rank-text">{niceName(x.name)}<span className="muted small"> · {String(x.medium)}{x.from && x.to && !(x.name.includes(String(x.from)) && x.name.includes(String(x.to))) ? `, ${niceName(String(x.from))} – ${niceName(String(x.to))}` : ''}</span></span></RowButton>
          </li>
        ))}
      </ul>
      <p className="muted small">Pipelines in use whose line on the map ends within 2 km.</p>
    </>
  );
}

function DiscoveryBody({ p, region, index, onPick }: { p: BaseProps; region: string; index: Props['index']; onPick: Props['onPick'] }) {
  const fieldId = p.fieldNpdid ? `${region}-field-${p.fieldNpdid}` : null;
  return (
    <>
      <div className="tiles">
        <Tile v={fmt(p.recoverableOe, 2)} l="MSm³ o.e. recoverable (est.)" big />
        <Tile v={p.discoveryYear ? String(p.discoveryYear) : '–'} l="Discovery year" />
      </div>
      <Facts
        rows={[
          ['Operator', p.operator ? niceOperator(p.operator) : null],
          ['Discovery well', p.discoveryWell],
          ['Area', p.area],
          [
            'Included in field',
            fieldId && index.has(fieldId) ? <button type="button" className="row-btn link" onClick={() => onPick(fieldId)}>{String(p.field)}</button> : p.field,
          ],
        ]}
      />
    </>
  );
}

function PipelineBody({ p }: { p: BaseProps }) {
  return (
    <Facts
      rows={[
        ['System', p.label ?? p.group],
        ['Pipeline no.', p.pipelineNo],
        ['From', niceName(p.from) || '–'],
        ['To', niceName(p.to) || '–'],
        ['Medium', p.medium && mediumLabel(String(p.medium))],
        ['Diameter', p.dimension ? `${p.dimension}"` : null],
        ['Length', p.lengthKm ? `${fmt(p.lengthKm, 0)} km` : null],
        ['Capacity', p.capacity],
        ['Max water depth', p.waterDepth ? `${fmt(p.waterDepth, 0)} m` : null],
        ['Group', p.group !== p.label ? p.group : null],
        ['Belongs to', niceName(p.belongsTo) || '–'],
        ['Start-up', p.startup ?? p.startYear],
        ['Operator', p.operator ? niceOperator(p.operator) : null],
        ['Owner', p.owner],
      ]}
    />
  );
}

function WellboreBody({ p }: { p: BaseProps }) {
  return (
    <Facts
      rows={[
        ['Alias', p.alias],
        ['Purpose', nice(p.purpose)],
        ['Type', nice(p.wellType)],
        ['Content', nice(p.content)],
        ['Result', p.result],
        ['Sidetracks', p.sidetracks],
        ['Spudded', p.entry],
        ['Completed', p.completion],
        ['Operator', p.operator ? niceOperator(p.operator) : null],
        ['Licence', p.licence],
        ['Location', p.onshore ? 'Onshore' : null],
        ['Field', niceName(p.field) || '–'],
        ['Discovery', p.discovery],
        ['Total depth (MD)', p.totalDepth ? `${fmt(p.totalDepth, 0)} m` : null],
        ['Water depth', p.waterDepth ? `${fmt(p.waterDepth, 0)} m` : null],
        ['Basin', p.basin],
        ['Formation at TD', nice(p.formationTd)],
        ['Reached pre-salt', p.preSalt ? 'Yes' : null],
        ['Age at TD', nice(p.ageTd)],
        ['Drilling facility', p.rig],
      ]}
    />
  );
}

function LicenceBody({ p }: { p: BaseProps }) {
  return (
    <Facts
      rows={[
        ['Type', p.licenceType],
        ['Operator', p.operator ? niceOperator(p.operator) : null],
        ['Licensees', p.licensees],
        ['Blocks', p.blocks],
        ['Fields', p.fields],
        ['Granted', p.granted],
        ['Valid to', p.validTo],
        ['Licensing round', p.round],
      ]}
    />
  );
}

function FlareBody({ p }: { p: BaseProps }) {
  const vols = (Array.isArray(p.vols) ? p.vols : []) as number[];
  const from = Number(p.from);
  const rows = vols.map((v, i) => ({ year: String(from + i), v }));
  const last = rows[rows.length - 1];
  const peak = rows.reduce((a, r) => (r.v > a.v ? r : a), rows[0] ?? { year: '–', v: 0 });
  return (
    <>
      <div className="tiles">
        <Tile v={fmt(last?.v ?? 0, 1)} l={`million m³ flared in ${last?.year ?? '–'}`} big />
        <Tile v={fmt(peak.v, 1)} l={`peak (${peak.year})`} />
      </div>
      {rows.length > 1 && (
        <div style={{ height: 150 }}>
          <Charts height="100%">
            {({ Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis }) => (
              <ResponsiveContainer>
                <BarChart data={rows} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
                  <XAxis dataKey="year" tick={{ fontSize: 10 }} interval={2} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(v: number) => [`${fmt(v, 1)} million m³`, 'Flared']} />
                  <Bar dataKey="v" fill={FLARE_COLOR} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Charts>
        </div>
      )}
      <Facts
        rows={[
          ['Type', p.type],
          ['Location', p.offshore ? 'Offshore' : 'Onshore'],
          ['Operator', p.operator ? niceOperator(p.operator) : null],
        ]}
      />
      <p className="muted small">
        Estimated from night-time satellite observations of the flame (VIIRS Nightfire). 1 bcm ≈ 6.3 million barrels of oil equivalent burnt
        without use.
      </p>
    </>
  );
}

function EmissionBody({ p, emissions }: { p: BaseProps; emissions: Props['emissions'] }) {
  if (p.gone) return <p>This estimate for a whole basin is no longer shown. The platforms, fields and plants here now have CO₂ figures of their own.</p>;
  // opened from a list: the years come with the region's lookup
  if (!Array.isArray(p.vols)) return <Skeleton h={220} />;
  const reported = p.basin && emissions && emissions !== 'missing' ? reportedNote(emissions, String(p.country)) : null;
  const from = Number(p.from);
  const rows = (p.vols as number[]).map((v, i) => ({ year: String(from + i), v }));
  const last = rows[rows.length - 1];
  const prev = rows[rows.length - 2];
  const change = prev && prev.v > 0 && last ? ((last.v - prev.v) / prev.v) * 100 : null;
  const ch4 = Number(p.ch4) || 0;
  return (
    <>
      <div className="tiles">
        <Tile v={fmt(last?.v ?? 0, 2)} l={`Mt CO₂e in ${last?.year ?? '–'}`} big />
        {change != null && <Tile v={`${change > 0 ? '+' : ''}${fmt(change, 0)} %`} l={`vs ${prev.year}`} />}
        {ch4 > 0 && <Tile v={fmt(ch4 * 1000, ch4 >= 0.1 ? 0 : 1)} l="kt methane" />}
      </div>
      {rows.length > 1 && (
        <div style={{ height: 150 }}>
          <Charts height="100%">
            {({ Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis }) => (
              <ResponsiveContainer>
                <BarChart data={rows} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
                  <XAxis dataKey="year" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(v: number) => [`${fmt(v, 2)} Mt CO₂e`, 'Emissions']} />
                  <Bar dataKey="v" fill={EMISSION_COLOR} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Charts>
        </div>
      )}
      <Facts
        rows={[
          ['Production', p.production != null ? `${fmt(Number(p.production), 2)} Mt CO₂e` : null],
          ['Transport', p.transport != null ? `${fmt(Number(p.transport), 2)} Mt CO₂e` : null],
          ['Location', p.basin ? (p.offshore ? 'Offshore basin' : 'Basin') : null],
        ]}
      />
      {reported && <p className="small">{reported}</p>}
      <p className="muted small">
        {p.basin
          ? 'A modelled estimate for the whole basin (oil & gas production and transport, incl. methane leaks, venting and flaring), placed at its centre – not a single field. Climate TRACE rates the confidence of these estimates as low.'
          : 'Modelled from the refinery’s capacity and throughput (Climate TRACE). '}
        CO₂ equivalents on a 100-year horizon.
      </p>
    </>
  );
}

/** A site with reported CO₂, opened from the map or the list: its figures, and the field, platforms or plant they are for. */
function SiteBody({ p, index, onPick }: { p: BaseProps; index: Props['index']; onPick: Props['onPick'] }) {
  const site = p as unknown as SiteEmission;
  // the main one can be in a region that is not loaded: the site's own name will do
  const objects = [...new Set([site.on, ...(site.also ?? [])])].filter((id): id is string => !!id && (id === site.on || index.has(id)));
  return (
    <>
      <SiteCo2Full site={site} />
      {objects.length > 0 && (
        <>
          <ListHead title="On the map" />
          <ul className="list wrap">
            {objects.map((id) => {
              const o = index.get(id)?.properties as BaseProps | undefined;
              return (
                <li key={id} onClick={() => onPick(id)}>
                  <RowButton className="rank-name"><span className="rank-text">{o ? niceName(o.name) : site.name}{o ? <span className="muted small"> · {KIND_LABEL[o.kind]}</span> : null}</span></RowButton>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}

/** CO₂ storage or oil recovery: tonnes a month or a year where they are published, who runs it, and who says so. */
function StorageBody({ p, onPick }: { p: BaseProps; onPick: Props['onPick'] }) {
  const rows = storageMonths(p.months as { from: string; t: (number | null)[] } | undefined);
  const link = (to: unknown) => {
    const { id, name } = (to ?? {}) as { id?: string; name?: string };
    return id ? <button type="button" className="row-btn link" onClick={() => onPick(id)}>{name}</button> : null;
  };
  const stored = Number(p.stored) || 0;
  const project = p.years ? (p as unknown as StorageProject) : null;
  const origin = p.origin ? String(p.origin) : '';
  return (
    <>
      {project && <StorageYears p={project} />}
      {stored > 0 && (
        <div className="tiles">
          <Tile v={fmt(stored, 0)} l={`tonnes stored since ${longDate(p.since)}`} big />
        </div>
      )}
      {rows.length > 1 && (
        <>
          <h3>Stored <span className="muted small">(tonnes a month)</span></h3>
          <ChartTable caption="CO₂ stored a month" rows={rows.map((r) => [r.month, r.t == null ? 'no figure' : `${fmt(r.t, 0)} t`])} />
          <div style={{ height: 150 }} aria-hidden="true">
            <Charts height="100%">
              {({ Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis }) => (
                <ResponsiveContainer>
                  <BarChart data={rows} margin={{ top: 8, right: 4, left: -14, bottom: 0 }}>
                    <XAxis dataKey="month" tick={{ fontSize: 10 }} interval="equidistantPreserveStart" minTickGap={12} />
                    <YAxis tick={{ fontSize: 10 }} tickFormatter={(v: number) => fmt(v, 0)} />
                    <Tooltip formatter={(v: number) => [`${fmt(v, 0)} t`, 'Stored']} />
                    <Bar dataKey="t" fill={STORAGE_COLOR} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Charts>
          </div>
        </>
      )}
      <Facts
        rows={[
          ['CO₂ from', origin && origin[0].toUpperCase() + origin.slice(1)],
          ['Storing since', stored > 0 || project ? null : longDate(p.since)],
          ['Operator', p.operator],
          ['Partners', p.partners],
          ['Part of licence', p.part],
          ['Granted', longDate(p.granted)],
          ['Valid to', longDate(p.validTo)],
          ['Injection well', p.well],
          ['Pipeline', link(p.pipeline)],
          ['Plant', link(p.plant)],
          ['Field', link(p.field)],
        ]}
      />
      {p.note ? <p className="small">{String(p.note)}</p> : null}
      {p.credit ? (
        <p className="small muted">
          Source: {p.url ? <a href={String(p.url)} target="_blank" rel="noreferrer">{String(p.credit)} ↗</a> : String(p.credit)}
        </p>
      ) : null}
    </>
  );
}

/** Credit line for features that come from a supplementary layer source. */
type Page = { label: string; url: string };
const pageLink = (s: Page) => <a href={s.url} target="_blank" rel="noreferrer">{s.label}</a>;

/** A plant that the atlas added itself (scripts/addedPlants.mjs). */
function AddedNote({ from, place }: { from: Page; place: Page }) {
  return <p className="muted small">Added by Crude Atlas, because the plant is missing from OGIM. Source: {pageLink(from)}; position: {pageLink(place)}.</p>;
}

function SourceNote({ src }: { src: unknown }) {
  const s = extraSource(src);
  if (!s) return null;
  return (
    <p className="small muted">
      Source: {s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.attribution ?? s.label}</a> : s.attribution ?? s.label}
      {s.licence ? ` (${s.licence})` : ''}
    </p>
  );
}

// ---------------------------------------------------------------------------

function Facts({ rows }: { rows: [string, unknown][] }) {
  const shown = rows.filter(([, v]) => v != null && v !== '' && v !== '–');
  if (!shown.length) return null;
  return (
    <dl className="facts">
      {shown.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v as ReactNode}</dd>
        </div>
      ))}
    </dl>
  );
}

function Tile({ v, l, big }: { v: string; l: string; big?: boolean }) {
  return (
    <div className={`tile${big ? ' big' : ''}`}>
      <div className="tile-v">{v}</div>
      <div className="tile-l">{l}</div>
    </div>
  );
}

function Badge({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <span className="badge" style={color ? { borderColor: color, color } : undefined}>
      {children}
    </span>
  );
}

function Skeleton({ h }: { h: number }) {
  return <div className="skeleton" style={{ height: h }} />;
}

