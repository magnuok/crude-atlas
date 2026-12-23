import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import MapView from './map/MapView';
import { clusteredView } from './map/layers';
import { isOn, normalizeLens, resolveLayers, setToggle } from '../shared/lensCore.ts';
import LayerControl from './components/LayerControl';
import PlaceBar from './components/PlaceBar';
import PlaceSummary from './components/PlaceSummary';
import Overview from './components/Overview';
import FeatureDetail from './components/FeatureDetail';
import Countries from './components/Countries';
import History from './components/History';
import TimelineBar from './components/TimelineBar';
import Search, { type SearchPick } from './components/Search';
import SettingsMenu from './components/SettingsMenu';
import AboutData from './components/AboutData';
import LensChips from './components/LensChips';
import MapLegend from './components/MapLegend';
import MoreMenu from './components/MoreMenu';
import { HistoryIcon, TourIcon } from './components/icons';
import Emissions from './components/Emissions';
import Browse, { queryTitle } from './components/Browse';
import { queryFromParams, rowsOf, type BrowseFile, type BrowseQuery, type BrowseRow } from '../shared/browseCore.ts';
import { useSwipeBack } from './lib/swipeBack';
import { createUrlWriter, paramsFromState, shouldPush, stateFromParams, type NavState } from './lib/navCore.ts';
import { areaCountries, companiesInPlace, countryRatios, dataBasis, deviatingCountries, deviationText, isWorldView, metricsFor, officialProduction, placeLabel, placeRows, viewPlace, viewTotals, type Place } from '../shared/placeCore.ts';
import { PANEL_W, RAIL_W, clampPanelWidth, isWidePanel } from './lib/panelCore.ts';
import FullButton from './components/FullButton';
import PanelResizer from './components/PanelResizer';
import Logo from './components/Logo';
import Nearby from './components/Nearby';
import VesselDetail from './components/VesselDetail';
import { VESSEL_LABELS, estimatePosition, useVessels } from './lib/ais';
import Mine, { MineSwitch, type MineLive } from './components/Mine';
import StarButton from './components/StarButton';
import ShareButton from './components/ShareButton';
import type { ShareTarget } from './lib/shareCore.ts';
import { useMine } from './lib/mine';
import type { SavedItem } from './lib/mineCore.ts';
import { niceName } from '../shared/names.ts';
import { completeThrough } from './lib/yearsCore.ts';
import Tour from './components/Tour';
import Shortcuts from './components/Shortcuts';
import PlaceReport from './components/PlaceReport';
import { companyCountries, parseReportKey } from './lib/reportCore.ts';
import { savedEntry } from './lib/mineCore.ts';
import StatusLine from './components/StatusLine';
import { shortcutAction } from './lib/shortcutsCore.ts';
import MapMenu, { type MenuPoint } from './components/MapMenu';
import { formatLatLon, placeId } from './lib/mapMenuCore.ts';
import { TOUR_STEP_MS, largestBasins, stepTour, tourStops } from './lib/tourCore.ts';
import { compass as compassPoint, formatKm, useGeolocation, type NearbyItem } from './lib/nearby';
import { useCompass } from './lib/compass';
import { requestNotifications, useProximityAlerts } from './lib/proximity';
import { CompanyDetail, CompanyList } from './components/Companies';
import { REGIONS, regionById, resolveDataBase } from './config/regions';
import { HISTORY_EVENTS, HISTORY_EVENTS_BY_ID } from './config/historyEvents';
import { FIRST_EVENT_YEAR, latestEventUpTo } from './lib/history';
import { useIsMobile } from './lib/useMobile';
import { useSheet } from './lib/sheet';
import { loadExtraSources, type ExtraSource } from './lib/extras';
import { countryName, type CountryOption } from './lib/countryNames';
import { loadBasins, loadBrowse, loadLookup, loadTileIndex, lookupFeature, tilesUrl, type TileIndex, type TileProblem } from './lib/tiles';
import type { BasinsFile } from './map/basins';
import { keepTrying, loadMap } from './lib/loadCore.ts';
import { loadSearchMain, loadSearchMore, searchEntry, type SearchEntry } from './lib/search';
import { groupOf } from '../shared/companyGroups.ts';
import { fmt, msm3ToKboed } from './lib/format';
import type { MapFocus } from './map/focus';
import { invalidateData, loadCompanies, loadCountries, loadCountryOutlines, loadHistory, loadSummary } from './lib/data';
import type { BaseProps, CompaniesFile, Company, CountriesFile, HistoryFile, HistoryState, LayerState, Lens, Summary, Toggle, ViewStats, WorldLayers } from './types';

const DEFAULT_LAYERS: LayerState = {
  lens: 'oilgas',
  extra: {},
  // mode, visible, world.countries/flows and tankers.on are derived from lens + extra (resolveLayers)
  mode: 'regions',
  visible: {
    density: true,
    fields: true,
    bubbles: true,
    discoveries: true,
    facilities: true,
    downstream: false,
    subsea: false,
    flaring: false,
    emissions: false,
    pipelines: true,
    wellbores: false,
    licences: false,
    grid: false,
  },
  fieldColor: 'hc',
  showInactive: false,
  basemap: 'light',
  sources: {},
  countries: [],
  imagery: 'map',
  minProductionKboed: 0,
  minAreaKm2: 0,
  hcFilter: 'all',
  producingOnly: false,
  world: { countries: true, flows: true, metric: 'balance', fuel: 'total', minFlowMtoe: 5 },
  tankers: { on: true, cats: { shuttle: true, crude: true, lng: true, lpg: false, product: false }, tracks: false },
};

const WORLD_BBOX: [number, number, number, number] = [-170, -55, 180, 75];
/**
 * A portrait phone cannot show the whole world: the map never zooms out further than the world's height, and
 * fitting WORLD_BBOX centred it on 0°, cut the Americas and filled the bottom with Antarctica. Phones start
 * a little closer, from the Americas to the Gulf, further north (a point with a zoom, as flyTo takes it).
 */
const PHONE_WORLD = { center: [-32, 22] as [number, number], zoom: 0.45 };
const phonePortrait = () => window.innerWidth <= 800 && window.innerHeight > window.innerWidth;
const worldBbox = (): [number, number, number, number] =>
  phonePortrait() ? [PHONE_WORLD.center[0], PHONE_WORLD.center[1], PHONE_WORLD.center[0], PHONE_WORLD.center[1]] : WORLD_BBOX;
/** "Show the whole world" as a flyTo target */
const worldFly = () => ({ bbox: worldBbox(), key: Date.now(), ...(phonePortrait() ? { zoom: PHONE_WORLD.zoom } : {}) });
const ALL_REGION_IDS = REGIONS.filter((r) => r.available).map((r) => r.id);

/** The panel's tabs; the Explore tab shows the panel of the lens that is on (Oil & gas, Energy & trade …). */
type Tab = 'explore' | 'companies' | 'mine' | 'nearby' | 'more';
/** Near me lives under Mine (Saved · Near me): it has no rail button of its own */
const TABS: Tab[] = ['explore', 'companies', 'mine'];
/** phones have no rail: settings, about the data and feedback get a tab of their own */
const MOBILE_TABS: Tab[] = [...TABS, 'more'];
const TAB_LABELS: Record<Tab, string> = { explore: 'Explore', companies: 'Companies', mine: 'Mine', nearby: 'Mine', more: 'More' };
const TAB_HINTS: Record<Tab, string> = {
  explore: 'What is in view – for the lens that is on',
  companies: 'Who produces: companies ranked by production and reserves',
  mine: 'Saved fields, companies, countries, tankers and places – and what is near you',
  nearby: 'What is near your current location',
  more: 'Tour, history, theme, about the data, feedback',
};
/** Panel title of the Explore tab per lens */
const LENS_TITLES: Record<Lens, string> = { oilgas: 'Explore', energy: 'Energy & trade', emissions: 'Emissions', history: 'History' };
/** Panel shown over the current tab – on phones – the map layers. */
type Overlay = 'layers';
/** what pick() is told about a feature it has not loaded yet: a search entry, its box when known */
type PickEntry = Omit<SearchEntry, 'bbox'> & { bbox?: SearchEntry['bbox'] };
const svg = (d: React.ReactNode) => (
  <svg className="tab-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>
);
const TAB_ICONS: Record<Tab, React.ReactNode> = {
  explore: svg(<><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>),
  nearby: svg(<><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.5" fill="currentColor" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></>),
  mine: svg(<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />),
  companies: svg(<><rect x="4" y="3" width="10" height="18" rx="1" /><path d="M14 9h6v12h-6M7 7h4M7 11h4M7 15h4" /></>),
  more: svg(<><circle cx="5" cy="12" r="1.3" fill="currentColor" /><circle cx="12" cy="12" r="1.3" fill="currentColor" /><circle cx="19" cy="12" r="1.3" fill="currentColor" /></>),
};
/** room the Tour's caption takes at the bottom of a phone's screen (px) */
const TOUR_CAPTION_H = 200;
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const GearIcon = () => svg(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>);
/** What a saved feature is, in Mine */
const KIND_NAMES: Record<string, string> = { field: 'Field', discovery: 'Discovery', facility: 'Facility', pipeline: 'Pipeline', wellbore: 'Wellbore', licence: 'Licence', flare: 'Gas flaring site', emission: 'Emission site' };
/** How long playback lingers on a year that has a storyline event (ms) */
const EVENT_HOLD_MS = 2500;

/**
 * Layer choices from the last visit (the user's changes to the lenses, filters, theme). The app always starts on
 * Oil & gas unless a link names another lens; prefs from before lenses (no `extra`) start without changes.
 */
function loadLayerPrefs(lens: Lens): LayerState {
  try {
    const s = JSON.parse(localStorage.getItem('ogm.layers') ?? 'null');
    if (s) return { ...DEFAULT_LAYERS, ...s, lens, extra: s.extra && typeof s.extra === 'object' ? s.extra : {}, visible: { ...DEFAULT_LAYERS.visible, ...s.visible }, world: { ...DEFAULT_LAYERS.world, ...s.world }, tankers: { ...DEFAULT_LAYERS.tankers, ...s.tankers, cats: { ...DEFAULT_LAYERS.tankers.cats, ...s.tankers?.cats } }, sources: { ...s.sources }, countries: Array.isArray(s.countries) ? s.countries : [] };
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_LAYERS, lens };
}

/** The lens a link asks for: ?lens=, or the older ?country= / ?tab=countries (World energy) and ?year= (History). */
function startLens(params: URLSearchParams): Lens {
  if (params.get('lens')) return normalizeLens(params.get('lens'));
  if (params.get('country') || params.get('tab') === 'countries') return 'energy';
  if (params.get('year') || params.get('tab') === 'history') return 'history';
  return 'oilgas';
}

/** The switch a feature belongs to – turned on when the feature is opened from search, Near me or a list. */
function toggleOf(kind: string): Toggle {
  switch (kind) {
    case 'field': return 'fields';
    case 'discovery': return 'discoveries';
    case 'pipeline': return 'pipelines';
    case 'wellbore': return 'wells';
    case 'flare': return 'flaring';
    case 'emission': return 'emissions';
    case 'licence': return 'licences';
    case 'vessel': return 'ships';
    default: return 'facilities';
  }
}

/** Region of a feature id ("no-field-43506" → "no"); OGIM / flaring ids carry no region. */
const regionOfId = (id: string) => {
  const r = id.split('-')[0];
  return ALL_REGION_IDS.includes(r) ? r : null;
};

/** Where the map starts without a #map= position: old ?region= links frame those regions, else the world. */
function startBounds(params: URLSearchParams): [number, number, number, number] {
  const requested = (params.get('region') ?? '').split(',').filter((id) => ALL_REGION_IDS.includes(id));
  if (!requested.length) return worldBbox();
  return requested.map((id) => regionById(id).bbox).reduce((b, r) => [Math.min(b[0], r[0]), Math.min(b[1], r[1]), Math.max(b[2], r[2]), Math.max(b[3], r[3])]);
}

export default function App() {
  const params = new URLSearchParams(location.search);
  const [initialBounds] = useState(() => startBounds(params));
  const [layers, setLayers] = useState<LayerState>(() => loadLayerPrefs(startLens(params)));
  /** what the map draws: the lens's layers with the user's changes */
  const mapLayers = useMemo(() => resolveLayers(layers), [layers]);
  const lens = layers.lens;
  /** Turn one switch on or off (kept as a change to the lens default). */
  const setLayerOn = useCallback((t: Toggle, on: boolean) => setLayers((l) => (isOn(l.lens, l.extra, t) === on ? l : { ...l, extra: setToggle(l.lens, l.extra, t, on) })), []);
  /** summary.json of every region – small, loaded at start (region statistics, country filter) */
  const [summaries, setSummaries] = useState<Record<string, Summary>>({});
  /** companies.json per region – loaded when the Companies tab or a company is opened */
  const [companyFiles, setCompanyFiles] = useState<Record<string, CompaniesFile> | null>(null);
  const [countryData, setCountryData] = useState<CountriesFile | null>(null);
  const [countryDataError, setCountryDataError] = useState<string | null>(null);
  const deepLink = !!(params.get('id') || params.get('company') || params.get('country') || params.get('year') || params.get('tab') || params.get('lens') || params.get('browse') || params.get('where') || params.get('stats'));
  const [tab, setTab] = useState<Tab>(params.get('company') || params.get('tab') === 'companies' ? 'companies' : params.get('tab') === 'nearby' || params.get('tab') === 'more' || params.get('tab') === 'mine' ? (params.get('tab') as Tab) : 'explore');
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  /** the app menu (theme, feedback, about the data) – ?tab=settings is the old link to the Settings panel */
  const [menuOpen, setMenuOpen] = useState(params.get('tab') === 'settings');
  /** "About the data" – ?tab=data, also the old link to the Data tab */
  const [aboutOpen, setAboutOpen] = useState(params.get('tab') === 'data');
  const [layersOpenDesktop, setLayersOpenDesktop] = useState(false);
  useEffect(() => {
    if (!layersOpenDesktop) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setLayersOpenDesktop(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [layersOpenDesktop]);
  const [companyId, setCompanyId] = useState<string | null>(params.get('company'));
  /** Explore (Oil & gas): the place's summary (null) or a list (What · Sort within the place) */
  const [browse, setBrowse] = useState<BrowseQuery | null>(() => queryFromParams(params));
  /**
   * The panel's place: what Explore and Companies are about. A country is also the map's focus (its
   * infrastructure in colour); old links name it with ?focus=.
   */
  const [place, setPlaceState] = useState<Place>(() => {
    const w = params.get('where') ?? (params.get('focus') ? `c:${params.get('focus')}` : 'world');
    return { where: /^(world|view|c:[A-Z]{2}|b:[a-z0-9-]+)$/.test(w) ? w : 'world' };
  });
  /** the official statistics of a data region (Overview), opened from the place summary */
  const [overviewRegion, setOverviewRegion] = useState<string | null>(() => (/^[a-z]+$/.test(params.get('stats') ?? '') ? params.get('stats') : null));
  /** the open list, within the place (the Countries list is always the world) */
  const browseList = useMemo<BrowseQuery | null>(
    () => (browse ? { ...browse, where: browse.what === 'countries' ? 'world' : place.where, viewBox: place.viewBox } : null),
    [browse, place],
  );
  const [countryCode, setCountryCode] = useState<string | null>(params.get('country'));
  /** the report open over the map – ?report=NO (a country) or ?report=b:<basin id> */
  const [report, setReport] = useState<string | null>(() => (parseReportKey(params.get('report')) ? params.get('report') : null));
  const reportKey = parseReportKey(report);
  /** fields saved in this visit before the field numbers were in: they get their figure once it is (fillSnaps) */
  const snapsWaiting = useRef(new Set<string>());
  const [snapWanted, setSnapWanted] = useState(false);
  /** country in focus on the map – the place, when it is a country: its infrastructure in colour, the rest dimmed */
  const focusCountry = place.where.startsWith('c:') ? place.where.slice(2) : null;
  const [selectedId, setSelectedId] = useState<string | null>(() => params.get('id'));
  const [flyTo, setFlyTo] = useState<{ bbox: [number, number, number, number]; key: number; zoom?: number; instant?: boolean } | null>(null);
  const [historyData, setHistoryData] = useState<HistoryFile | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [hist, setHist] = useState<HistoryState>(() => ({
    year: Number(params.get('year')) || FIRST_EVENT_YEAR,
    fuel: 'oil',
    eventId: null,
    playing: false,
    speed: 2,
    follow: true,
  }));
  const [hover, setHover] = useState<{ name: string; sub: string; x: number; y: number } | null>(null);
  const [view, setView] = useState<ViewStats | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const filteredRef = useRef(false);
  filteredRef.current = layers.countries.length > 0;
  const mobile = useIsMobile();
  /** what the user saved (Mine), on this device */
  const mine = useMine();
  const { fill: fillMine } = mine;
  const minesHas = (kind: SavedItem['kind']) => mine.items.some((x) => x.kind === kind);
  /** the Tour: which stop, playing or paused; null when not touring. ?tour starts it once the basins are in. */
  const [tour, setTour] = useState<{ i: number; playing: boolean } | null>(null);
  const tourOnLoad = useRef(params.has('tour'));
  const historyOn = lens === 'history';
  const touring = !!tour;
  /** the map menu (right-click / long press), where it was opened */
  const [mapMenu, setMapMenu] = useState<MenuPoint | null>(null);
  const closeMapMenu = useCallback(() => setMapMenu(null), []);
  const [helpOpen, setHelpOpen] = useState(false);
  // the map comes first: the panel opens when there is something to show (a link, a click, a tab)
  const [panelOpenDesktop, setPanelOpenDesktop] = useState(deepLink);
  const sheet = useSheet(mobile, deepLink && !(historyOn && !params.get('id')) ? 'half' : 'peek');
  const { ensure: ensureSheet, limit: limitSheet } = sheet;
  /** Desktop: open the side panel. Phone: make sure at least half of the bottom sheet is showing. */
  const setPanelOpen = useCallback((open: boolean) => {
    setPanelOpenDesktop(open);
    if (open) ensureSheet('half');
  }, [ensureSheet]);
  const panelOpen = mobile || panelOpenDesktop;
  /** the panel's width on desktop, dragged by its edge (PanelResizer) */
  const [panelWanted, setPanelWanted] = useState(() => {
    try { return Number(localStorage.getItem('ogm.panelW')) || PANEL_W; } catch { return PANEL_W; }
  });
  const [winW, setWinW] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setWinW(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const panelW = clampPanelWidth(panelWanted, winW);
  const setPanelW = useCallback((w: number) => {
    setPanelWanted(w);
    try { localStorage.setItem('ogm.panelW', String(w)); } catch { /* ignore */ }
  }, []);
  const leftInset = mobile || touring ? 0 : RAIL_W + (panelOpen ? panelW + 12 : 0);
  /** the panel as a full page over the map (?full=1) – what is about one thing, a list or the companies */
  const [fullWanted, setFull] = useState(params.get('full') === '1');
  const canFull = !mobile && panelOpenDesktop && !touring && (!!selectedId || tab === 'companies' || (tab === 'explore' && lens !== 'history'));
  const full = fullWanted && canFull;
  useEffect(() => { if (fullWanted && !canFull) setFull(false); }, [fullWanted, canFull]);
  const wide = !mobile && (full || isWidePanel(panelW));
  /** Bumped when a data snapshot was rebuilt from Settings – everything derived from public/data reloads. */
  const [dataVersion, setDataVersion] = useState(0);
  // supplementary layer sources from the manifest; the user can switch each one off (layers.sources)
  const [extraSources, setExtraSources] = useState<ExtraSource[]>([]);
  useEffect(() => {
    loadExtraSources().then(setExtraSources).catch(() => setExtraSources([]));
  }, [dataVersion]);
  const activeExtras = useMemo(() => extraSources.filter((e) => layers.sources[e.id] !== false), [extraSources, layers.sources]);
  const disabledSources = useMemo(() => extraSources.filter((e) => layers.sources[e.id] === false).map((e) => e.id), [extraSources, layers.sources]);

  // every country with production in the data, largest producer first (country filter in Layers)
  const countryOptions = useMemo<CountryOption[]>(() => {
    const oe = new Map<string, number>();
    for (const s of Object.values(summaries)) {
      const per = s.perCountry && Object.keys(s.perCountry).length ? Object.entries(s.perCountry) : [[s.country, s.last12?.oe ?? 0] as [string, number]];
      for (const [code, v] of per) if (/^[A-Z]{2}$/.test(code)) oe.set(code, (oe.get(code) ?? 0) + (Number(v) || 0));
    }
    return [...oe].map(([code, v]) => ({ code, name: countryName(code), oe12: v })).sort((a, b) => b.oe12 - a.oe12 || a.name.localeCompare(b.name));
  }, [summaries]);
  const countryFilter = useMemo(() => {
    if (!layers.countries.length) return null;
    return { names: layers.countries.map((c) => countryOptions.find((o) => o.code === c)?.name ?? countryName(c)) };
  }, [layers.countries, countryOptions]);

  // vector tiles + lookup files (scripts/build-tiles.mjs); the version is part of every URL
  const [tileIndex, setTileIndex] = useState<TileIndex | null>(null);
  const [basins, setBasins] = useState<BasinsFile | null>(null);
  useEffect(() => {
    if (tileIndex) return keepTrying(() => loadBasins(tileIndex), { done: setBasins });
  }, [tileIndex]);
  const [tileProblem, setTileProblem] = useState<TileProblem | null>(null);
  useEffect(() => {
    loadTileIndex().then((t) => {
      const ok = typeof t !== 'string';
      setTileIndex(ok ? t : null);
      setTileProblem(ok ? null : t);
    });
  }, [dataVersion]);
  // no data: look again now and then, and as soon as the connection is back
  useEffect(() => {
    if (tileProblem !== 'unreachable') return;
    let busy = false;
    const again = async () => {
      if (busy) return;
      busy = true;
      if (await resolveDataBase() && typeof (await loadTileIndex()) !== 'string') window.location.reload();
      busy = false;
    };
    const t = window.setInterval(again, 15000);
    window.addEventListener('online', again);
    return () => { window.clearInterval(t); window.removeEventListener('online', again); };
  }, [tileProblem]);
  const index = useRef(new Map<string, GeoJSON.Feature>());
  const [indexVersion, setIndexVersion] = useState(0);
  const pendingFly = useRef<string | null>(selectedId);
  /** props of the feature last clicked on the map / picked in search – shown until the lookup with all properties is in */
  const clicked = useRef<BaseProps | null>(null);

  // --- lookups: full properties of the features of a region, fetched when one of them is opened --------
  const loadedLookups = useRef(new Set<string>());
  /** Rejects when a file did not come and is worth another try; the ones that came are in use. */
  const ensureLookups = useCallback(async (regions: string[], wells = false) => {
    if (!tileIndex) return;
    const loaded = loadedLookups.current;
    const wanted = regions.flatMap((r) => [r, ...(wells ? [`${r}.wells`] : [])]).filter((k) => !loaded.has(k) && k in tileIndex.lookupBytes);
    if (!wanted.length) return;
    const { loaded: lists, error } = await loadMap(wanted, (k) => loadLookup(tileIndex, k.replace(/\.wells$/, ''), k.endsWith('.wells')));
    if (loadedLookups.current !== loaded) return; // another data version meanwhile
    // someone else may have asked for the same file and been first
    const fresh = Object.entries(lists).filter(([k]) => !loaded.has(k));
    if (fresh.length) {
      for (const [k, list] of fresh) {
        loaded.add(k);
        for (const rec of list) index.current.set(rec.p.id, lookupFeature(rec));
      }
      setIndexVersion((v) => v + 1);
      if (pendingFly.current && index.current.has(pendingFly.current)) {
        const f = index.current.get(pendingFly.current)!;
        pendingFly.current = null;
        // a shared link jumps straight there; later picks fly
        setFlyTo({ bbox: bbox(f.geometry), key: Date.now(), instant: !viewRef.current });
      }
    }
    if (error) throw error;
  }, [tileIndex]);
  useEffect(() => {
    loadedLookups.current = new Set();
    index.current.clear();
  }, [tileIndex]);
  // the selected feature's region (OGIM / flaring ids: from the clicked props or the search index)
  useEffect(() => {
    if (!selectedId || !tileIndex) return;
    const well = selectedId.includes('-wellbore-');
    const direct = (clicked.current?.id === selectedId && typeof clicked.current.region === 'string' ? clicked.current.region : null) ?? regionOfId(selectedId);
    return keepTrying(async () => {
      const region = direct ?? (await searchEntry(tileIndex, selectedId))?.region;
      if (region) await ensureLookups([region], well);
    });
  }, [selectedId, tileIndex, ensureLookups]);

  // --- global search index --------------------------------------------------------------------------
  const [searchEntries, setSearchEntries] = useState<SearchEntry[]>([]);
  const [searchMoreLoading, setSearchMoreLoading] = useState(false);
  const searchEntriesRef = useRef(searchEntries);
  searchEntriesRef.current = searchEntries;
  /** the search box has been used */
  const [searchWanted, setSearchWanted] = useState(false);
  useEffect(() => {
    if (!searchWanted || !tileIndex) return;
    let active = true;
    setSearchMoreLoading(true);
    const stop = keepTrying(async () => {
      const main = await loadSearchMain(tileIndex);
      if (active) setSearchEntries(main);
      return [...main, ...(await loadSearchMore(tileIndex))];
    }, {
      done: (all) => { setSearchEntries(all); setSearchMoreLoading(false); },
      failed: (_, again) => { if (!again) setSearchMoreLoading(false); },
    });
    return () => { active = false; stop(); };
  }, [searchWanted, tileIndex]);
  const wells = useMemo(
    () => (mapLayers.visible.wellbores ? [...index.current.values()].map((f) => f.properties as BaseProps).filter((p) => p.kind === 'wellbore') : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [indexVersion, mapLayers.visible.wellbores],
  );

  useEffect(() => {
    return keepLoadingRegions(loadSummary, setSummaries);
  }, [dataVersion]);

  /** the map shows only some countries (Layers → Filters) */
  const filtered = layers.countries.length > 0;
  /** the whole world is in view, nothing filtered or in focus: its official production, the same figures as the panel's */
  const worldInView = !!view && !filtered && !companyId && !focusCountry && isWorldView(view.bounds);
  const worldOfficial = useMemo(() => (countryData?.world ? officialProduction(countryData.world, countryData.world) : null), [countryData]);
  const viewOfficial = worldInView ? worldOfficial : null;
  // the browse index (tiles/lookup/browse.json): loaded the first time a list needs it
  const [browseFile, setBrowseFile] = useState<BrowseFile | 'missing' | null>(null);
  // the summary needs it for any place; Companies for a place that is not the world (equity of the fields in it)
  // the status line counts the panel's own rows: what the tiles hold depends on the zoom, and never adds up to quite the same
  const statusWantsRows = !!view && !historyOn && !touring && !(worldInView && (viewOfficial || !countryData && !countryDataError));
  const browseWanted = statusWantsRows || full || !!browseList || !!report || snapWanted || (tab === 'mine' && minesHas('feature')) || (tab === 'explore' && lens === 'oilgas' && panelOpen && (!mobile || sheet.snap !== 'peek')) || (tab === 'companies' && place.where !== 'world');
  useEffect(() => {
    if (!browseWanted || !tileIndex || browseFile) return;
    return keepTrying(() => loadBrowse(tileIndex), { done: (f) => setBrowseFile(f ?? 'missing'), failed: (_, again) => { if (!again) setBrowseFile('missing'); } });
  }, [browseWanted, tileIndex, browseFile]);
  useEffect(() => setBrowseFile(null), [tileIndex]);

  // company files (equity per field) are only needed for the Companies tab
  const companiesWanted = tab === 'companies' || !!companyId || browseList?.what === 'companies' || (tab === 'mine' && minesHas('company'));
  useEffect(() => {
    if (!companiesWanted) return;
    return keepLoadingRegions(loadCompanies, setCompanyFiles);
  }, [dataVersion, companiesWanted]);
  const allCompanies = useMemo(() => (companyFiles ? mergeCompanies(Object.values(companyFiles)) : null), [companyFiles]);

  // --- The place: its fields, name and data basis ---------------------------------------------------
  const allFieldRows = useMemo(() => (browseFile && browseFile !== 'missing' ? rowsOf(browseFile, 'fields') : null), [browseFile]);
  /** the fields of the place (null: still loading, or the world when no index) */
  const placeFields = useMemo(() => {
    const rows = allFieldRows ? placeRows(allFieldRows, place) : null;
    // the map area is what the map shows: with a country filter only those countries
    return rows && place.where === 'view' && layers.countries.length ? rows.filter((r) => layers.countries.includes(r.country)) : rows;
  }, [allFieldRows, place, layers.countries]);
  const worldTotal = useMemo(() => allFieldRows?.reduce((sum, f) => sum + (Number(f.oe12) || 0), 0) ?? 0, [allFieldRows]);
  const placeRegions = useMemo(() => [...new Set((placeFields ?? []).filter((f) => Number(f.oe12) > 0).map((f) => String(f.region ?? '')).filter(Boolean))], [placeFields]);
  const placeBasis = placeFields ? dataBasis(placeRegions, REGION_SOURCES).text : place.where === 'world' ? 'Reported where available, estimates elsewhere' : '';
  const placeName = placeLabel(place, {
    countryName,
    basinName: (id) => basins?.basins.find((b) => b.id === id)?.name ?? id,
    area: place.where === 'view' && place.viewBox && placeFields ? areaCountries(placeFields, place.viewBox) : undefined,
  });
  const areaMoved = place.where === 'view' && !!view && !!place.viewBox && view.bounds.some((v, i) => Math.abs(v - place.viewBox![i]) > 1e-3);
  /** a country or basin inside one authority's data: its own statistics (production history, reserves) */
  const official = useMemo(() => {
    if (!/^[cb]:/.test(place.where) || placeRegions.length !== 1) return null;
    const r = placeRegions[0];
    const src = regionById(r).sourceShort;
    return src && src !== 'Global Energy Monitor' && summaries[r] ? { region: r, label: `Production history and reserves (${src})` } : null;
  }, [place.where, placeRegions, summaries]);
  // links from before company groups name a legal entity (?company=equinor-energy-as): go to its group
  useEffect(() => {
    if (!companyId || !companyFiles || !allCompanies || allCompanies.companies.some((c) => c.id === companyId)) return;
    const entity = Object.values(companyFiles).flatMap((f) => f.companies).find((c) => c.id === companyId);
    if (!entity) return;
    // the same page under its group's name: in place of the history entry
    replaceNext.current = true;
    setCompanyId(groupOf(entity.name).id);
  }, [companyId, companyFiles, allCompanies]);
  /** the companies with their numbers in the place (the world: their totals) */
  const companiesRanked = useMemo(() => {
    if (!allCompanies) return null;
    if (place.where === 'world') return companiesInPlace(allCompanies.companies, null);
    if (browseFile === 'missing') return [];
    return placeFields ? companiesInPlace(allCompanies.companies, placeFields) : null;
  }, [allCompanies, place.where, placeFields, browseFile]);

  useEffect(() => {
    return keepTrying(loadCountries, {
      done: (data) => { setCountryData(data); setCountryDataError(null); },
      failed: (error, again) => {
        console.error('Unable to load country energy data', error);
        setCountryData(null);
        setCountryDataError(`Country energy data could not be loaded. ${again ? 'Trying again …' : 'Refresh the data snapshot and try again.'}`);
      },
    });
  }, [dataVersion]);

  const onDataRefreshed = useCallback((sources: string[]) => {
    invalidateData();
    if (sources.includes('history')) setHistoryData(null);
    setDataVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('ogm.layers', JSON.stringify(layers));
    } catch {
      /* ignore */
    }
  }, [layers]);

  // The panel in the URL, so it can be shared (the camera is in #map=), and its pages in the browser's history:
  // a new page is pushed, so the system's back, the browser's back and the panel's "←" all go back to it; a change
  // within a page (sort, place, a map click from one feature to the next) replaces.
  const navState: NavState = {
    tab, lens, where: place.where, browse, id: selectedId, company: companyId, about: aboutOpen,
    focus: null, country: countryCode, year: lens === 'history' ? hist.year : null, stats: overviewRegion, report, full,
  };
  const navRef = useRef(navState);
  navRef.current = navState;
  const prevNav = useRef<NavState | null>(null);
  /** the next change was a click on the map (feature → feature replaces) */
  const lastPickFromMap = useRef(false);
  /** the next change restores or goes back to a page: replace, never push */
  const replaceNext = useRef(false);
  /** history writes that cannot fail the app, a run of replaces (the timeline's years) coalesced */
  const [urlWriter] = useState(() =>
    createUrlWriter(history, {
      // the map writes its camera into #map= by itself – a delayed write keeps the current one
      freshen: (url) => {
        const u = new URL(url, location.href);
        u.hash = location.hash;
        return u;
      },
    }),
  );
  useEffect(() => {
    const u = new URL(location.href);
    u.search = new URLSearchParams(paramsFromState(navState)).toString();
    const st = history.state as { ca?: boolean; depth?: number } | null;
    const depth = st?.ca && typeof st.depth === 'number' ? st.depth : 0;
    const prev = prevNav.current;
    if (prev && !replaceNext.current && u.search !== location.search && shouldPush(prev, navState, { fromMap: lastPickFromMap.current })) {
      urlWriter.push({ ca: true, depth: depth + 1 }, u);
    } else urlWriter.replace({ ca: true, depth }, u);
    prevNav.current = navState;
    replaceNext.current = false;
    lastPickFromMap.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, companyId, place.where, countryCode, tab, lens, navState.year, aboutOpen, browse, overviewRegion, report, full]);
  // the browser's back and forward: the page the URL names (the map stays where it is)
  useEffect(() => {
    const onPop = () => {
      // a replace still waiting belongs to the entry the browser has left
      urlWriter.cancel();
      const s = stateFromParams(new URLSearchParams(location.search), navRef.current);
      replaceNext.current = true;
      // a popstate that changes nothing leaves no effect run to clear the mark
      requestAnimationFrame(() => { replaceNext.current = false; });
      setTab(s.tab);
      setLayers((l) => (l.lens === s.lens ? l : { ...l, lens: s.lens as Lens }));
      setPlaceState((p) => (p.where === s.where ? p : s.where === 'view' && viewRef.current ? viewPlace(viewRef.current.bounds, filteredRef.current) : { where: s.where }));
      setBrowse(s.browse);
      setSelectedId(s.id);
      setCompanyId(s.company);
      setAboutOpen(s.about);
      setCountryCode(s.country);
      setOverviewRegion(s.stats ?? null);
      setReport(s.report ?? null);
      setFull(!!s.full);
      if (s.year != null) setHist((h) => ({ ...h, year: s.year as number, playing: false }));
      if (s.id || s.company || s.browse || s.stats || s.tab !== 'explore') setPanelOpenDesktop(true);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [urlWriter]);
  /**
   * A panel "←": back in the browser's history when the page came from this visit; on the page a link opened,
   * `parent` (what "←" did before), in place of the link's entry so the system's back still leaves the site.
   */
  const goBack = useCallback((parent: () => void) => {
    const st = history.state as { ca?: boolean; depth?: number } | null;
    if (st?.ca && (st.depth ?? 0) > 0) {
      urlWriter.flush();
      history.back();
      return;
    }
    replaceNext.current = true;
    parent();
  }, [urlWriter]);

  // --- Full page ----------------------------------------------------------------
  /** the page (URL) the full page was opened from: back to it when nothing else changed since */
  const fullFrom = useRef<string | null>(null);
  const pageUrl = (s: NavState) => new URLSearchParams(paramsFromState({ ...s, full: false })).toString();
  const openFull = () => {
    fullFrom.current = pageUrl(navState);
    setFull(true);
  };
  const closeFull = () => {
    const from = fullFrom.current;
    fullFrom.current = null;
    if (from != null && from === pageUrl(navState)) goBack(() => setFull(false));
    else {
      replaceNext.current = true;
      setFull(false);
    }
  };

  // --- History timeline -------------------------------------------------------
  useEffect(() => {
    // the timeline, or a country report's production history
    if ((!historyOn && reportKey?.kind !== 'country') || historyData) return;
    return keepTrying(loadHistory, {
      done: (data) => {
        setHistoryData(data);
        setHistoryError(null);
        // first time the timeline opens: the story is global, so start from the whole world
        if (historyOn) setFlyTo(worldFly());
      },
      failed: (error, again) => {
        console.error('Unable to load history data', error);
        setHistoryError(`Historical production data could not be loaded. ${again ? 'Trying again …' : 'Run `npm run fetch:history` and try again.'}`);
      },
    });
  }, [historyOn, historyData, reportKey?.kind]);
  const timelineFrom = Math.min(FIRST_EVENT_YEAR, historyData?.from ?? FIRST_EVENT_YEAR);
  const timelineTo = historyData?.to ?? new Date().getFullYear();
  const patchHist = useCallback((patch: Partial<HistoryState>) => setHist((h) => ({ ...h, ...patch })), []);
  const activeEvent = (hist.eventId ? HISTORY_EVENTS_BY_ID.get(hist.eventId) : undefined) ?? latestEventUpTo(hist.year);
  /** Jump the timeline to an event, show its story and fly there. */
  const pickEvent = useCallback((id: string) => {
    const e = HISTORY_EVENTS_BY_ID.get(id);
    if (!e) return;
    setHist((h) => ({ ...h, year: e.year, eventId: e.id, playing: false }));
    setSelectedId(null);
    setOverlay(null);
    setPanelOpen(true);
    limitSheet('half');
    setFlyTo({ bbox: [e.lon, e.lat, e.lon, e.lat], key: Date.now(), zoom: e.zoom ?? 4.5 });
  }, [setPanelOpen, limitSheet]);
  // playback: one year per tick, lingering on years with a storyline event (and flying there when following)
  const histRef = useRef(hist);
  histRef.current = hist;
  useEffect(() => {
    if (!historyOn || !hist.playing) return;
    // the story card should be visible while the story plays
    setSelectedId(null);
    let timer = 0;
    const tick = () => {
      const h = histRef.current;
      if (h.year >= timelineTo) {
        setHist((x) => ({ ...x, playing: false }));
        return;
      }
      const year = h.year + 1;
      const event = HISTORY_EVENTS.find((e) => e.year === year);
      if (event && h.follow) setFlyTo({ bbox: [event.lon, event.lat, event.lon, event.lat], key: Date.now(), zoom: event.zoom ?? 4.5 });
      setHist((x) => ({ ...x, year, eventId: event?.id ?? null }));
      timer = window.setTimeout(tick, 1000 / h.speed + (event ? EVENT_HOLD_MS : 0));
    };
    timer = window.setTimeout(tick, 1000 / hist.speed);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyOn, hist.playing, timelineTo]);
  useEffect(() => {
    if (!historyOn) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest('input, select, textarea, button, a')) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const step = (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 10 : 1);
        setHist((h) => ({ ...h, year: Math.min(timelineTo, Math.max(timelineFrom, h.year + step)), eventId: null, playing: false }));
        e.preventDefault();
      } else if (e.key === ' ') {
        setHist((h) => ({ ...h, playing: !h.playing }));
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [historyOn, timelineFrom, timelineTo]);
  // --- Tour ----------------------------------------------------------------------------------------
  const stops = useMemo(() => (basins ? tourStops(basins.basins, { world: worldBbox() }) : []), [basins]);
  /** the empty search box: fly to one of the largest basins */
  const jumps = useMemo(() => (basins ? largestBasins(basins.basins, 8) : []), [basins]);
  const startTour = useCallback(() => {
    if (stops.length < 2) return;
    setLayersOpenDesktop(false);
    setMenuOpen(false);
    setHover(null);
    // the tour is about the basins: Oil & gas with the fields on, and no company, country or selection in the way
    setLayers((l) => ({ ...l, lens: 'oilgas', extra: setToggle('oilgas', l.extra, 'fields', true) }));
    setHist((h) => (h.playing ? { ...h, playing: false } : h));
    setSelectedId(null);
    setCompanyId(null);
    setPlaceState({ where: 'world' });
    setTour({ i: 0, playing: true });
  }, [stops.length]);
  const endTour = useCallback(() => {
    setTour(null);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }, []);
  useEffect(() => {
    if (tourOnLoad.current && stops.length >= 2) {
      tourOnLoad.current = false;
      startTour();
    }
  }, [stops.length, startTour]);
  // fly to the stop: the whole world first, then each basin
  useEffect(() => {
    if (!tour) return;
    const stop = stops[tour.i];
    if (!stop) return;
    if (stop.world) setFlyTo({ ...worldFly(), instant: reducedMotion() });
    else setFlyTo({ bbox: stop.bbox, key: Date.now(), instant: reducedMotion() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tour?.i, touring]);
  useEffect(() => {
    if (!tour?.playing || stops.length < 2) return;
    const t = window.setTimeout(() => setTour((x) => (x ? { ...x, i: stepTour(x.i, stops.length, 1) } : x)), TOUR_STEP_MS);
    return () => window.clearTimeout(t);
  }, [tour?.i, tour?.playing, stops.length]);
  useEffect(() => {
    if (!touring) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') endTour();
      else if (e.key === 'ArrowRight') setTour((x) => (x ? { ...x, i: stepTour(x.i, stops.length, 1) } : x));
      else if (e.key === 'ArrowLeft') setTour((x) => (x ? { ...x, i: stepTour(x.i, stops.length, -1) } : x));
      else if (e.key === ' ') {
        e.preventDefault();
        setTour((x) => (x ? { ...x, playing: !x.playing } : x));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [touring, endTour, stops.length]);

  const openTab = (next: Tab) => {
    // Explore is about today: it leaves the timeline, which has a button of its own
    if (next === 'explore' && historyOn) setLens('oilgas');
    setTab(next);
    setOverlay(null);
    setSelectedId(null);
    setPanelOpen(true);
  };
  /**
   * A lens chip, or History in the rail: the map's layers and the Explore panel switch together. A company or country in focus stays –
   * the timeline shows the past instead. Energy & trade and History are about countries: they start from the world.
   */
  const setLens = useCallback((next: Lens) => {
    setLayers((l) => (l.lens === next ? l : { ...l, lens: next }));
    setTab('explore');
    setOverlay(null);
    setSelectedId(null);
    setPanelOpenDesktop(true);
    if (next === 'history') {
      setCompanyId(null);
      setPlaceState({ where: 'world' });
    } else setHist((h) => (h.playing ? { ...h, playing: false } : h));
    if (next !== lens && ((next === 'history' && historyData) || next === 'energy')) setFlyTo(worldFly());
  }, [lens, historyData]);
  /** History shows in the Explore panel but has its own button in the rail; on phones it is under More. */
  const historyShown = historyOn && tab === 'explore';
  const tabShown = (t: Tab) => (historyShown ? mobile && t === 'more' : tab === t || (t === 'mine' && tab === 'nearby'));
  /** History in the rail (phones: More): opens the timeline, or closes its panel when it is already showing. */
  const openHistory = () => {
    setLayersOpenDesktop(false);
    if (!mobile && historyShown && panelOpenDesktop && !selectedId && !overlay) {
      setPanelOpenDesktop(false);
      return;
    }
    setLens('history');
    // phones: History is watched on the map – its panel is a pull on the sheet away
    limitSheet('peek');
  };
  /** Rail button: opens that tab, or closes the panel when it is already showing it. */
  const railTab = (next: Tab) => {
    setLayersOpenDesktop(false);
    const showing = tabShown(next);
    if (panelOpenDesktop && showing && !selectedId && !overlay) {
      setPanelOpenDesktop(false);
      return;
    }
    if (next === 'nearby') {
      onLocate();
      return;
    }
    openTab(next);
  };

  const select = useCallback((p: BaseProps | null) => {
    // a click on the map closes the layers drop-down (desktop) – it covered the map until closed by hand
    setLayersOpenDesktop(false);
    clicked.current = p;
    lastPickFromMap.current = true;
    setSelectedId(p?.id ?? null);
    if (p) setPanelOpen(true);
  }, [setPanelOpen]);

  /** Infrastructure opened while its switch is off: to the lens it belongs to, rather than one more change on top of a lens about something else. */
  const showLayerOf = useCallback((kind: string, well = false) => {
    const t = well ? 'wells' : toggleOf(kind as SearchEntry['kind']);
    const home: Lens = t === 'flaring' || t === 'emissions' ? 'emissions' : 'oilgas';
    if (t !== 'ships') setLayers((l) => (isOn(l.lens, l.extra, t) ? l : { ...l, lens: home }));
  }, []);
  /** Open a feature and fly to it – at once when its bbox is known, else as soon as its region's lookup is in. */
  const pick = useCallback((id: string, entry?: PickEntry) => {
    const f = index.current.get(id);
    if (!f && entry) clicked.current = { id, name: entry.name, kind: entry.kind as BaseProps['kind'], region: entry.region, country: entry.country };
    setSelectedId(id);
    setPanelOpen(true);
    limitSheet('half');
    // a list knows only a pipeline's midpoint: wait for its lookup, and show the whole of it
    const box = f ? bbox(f.geometry) : entry?.kind === 'pipeline' && entry.bbox && entry.bbox[0] === entry.bbox[2] ? undefined : entry?.bbox;
    // a point (a field's bubble, a platform): close enough to see it among its neighbours
    if (box) setFlyTo({ bbox: box, key: Date.now(), zoom: box[0] === box[2] && box[1] === box[3] ? (f ? 11 : 8) : undefined });
    else pendingFly.current = id;
  }, [setPanelOpen, limitSheet]);

  const rankById = new Map((allCompanies?.companies ?? []).map((c, i) => [c.id, i] as const));
  const company = companyId ? allCompanies?.companies.find((c) => c.id === companyId) ?? null : null;
  const companyShares = useMemo(() => (company ? Object.fromEntries(company.fields.map((f) => [f.id, f.share])) : null), [company]);
  const focus = useMemo<MapFocus | null>(() => {
    if (company) return { kind: 'company', id: company.id, name: company.short, fieldIds: company.fields.map((f) => f.id) };
    if (focusCountry) return { kind: 'country', code: focusCountry, name: countryName(focusCountry) };
    return null;
  }, [company, focusCountry]);

  const pickCompany = useCallback(
    (id: string, entry?: SearchEntry) => {
      setTab('companies');
      setCompanyId(id);
      setSelectedId(null);
      setOverlay(null);
      setPanelOpen(true);
      limitSheet('half');
      const fly = (e?: SearchEntry) => { if (e) setFlyTo({ bbox: e.bbox, key: Date.now() }); };
      if (entry) fly(entry);
      else if (tileIndex) searchEntry(tileIndex, id).then(fly).catch(() => undefined);
    },
    [setPanelOpen, limitSheet, tileIndex],
  );

  // --- Near me ------------------------------------------------------------------
  const geo = useGeolocation();
  const { start: startGeo } = geo;
  const compass = useCompass();
  const [alertKm, setAlertKmState] = useState(() => {
    try { return Number(localStorage.getItem('ogm.alertKm')) || 0; } catch { return 0; }
  });
  const setAlertKm = useCallback((km: number) => {
    setAlertKmState(km);
    try { localStorage.setItem('ogm.alertKm', String(km)); } catch { /* ignore */ }
    if (km > 0) void requestNotifications();
  }, []);
  const [nearPromptDismissed, setNearPromptDismissed] = useState(() => {
    try { return localStorage.getItem('ogm.nearPrompt') === 'off'; } catch { return false; }
  });
  const dismissNearPrompt = useCallback(() => {
    setNearPromptDismissed(true);
    try { localStorage.setItem('ogm.nearPrompt', 'off'); } catch { /* ignore */ }
  }, []);
  const proximity = useProximityAlerts(geo.status === 'off' ? null : geo.location, alertKm, dataVersion);
  const toggleImagery = useCallback(() => setLayers((l) => ({ ...l, imagery: l.imagery === 'satellite' ? 'map' : 'satellite' })), []);
  /** fly to the first fix after the user asked for their location */
  const centerOnFix = useRef(false);
  const [nearbyRadius, setNearbyRadiusState] = useState(() => {
    try { return Number(localStorage.getItem('ogm.nearbyRadius')) || 50; } catch { return 50; }
  });
  /** Centre on the user with the whole search circle in view. */
  const centerOnMe = useCallback((km = nearbyRadius) => {
    const loc = geo.location;
    if (!loc) return;
    limitSheet('half');
    setFlyTo({ bbox: circleBbox(loc.lon, loc.lat, km), key: Date.now() });
  }, [geo.location, nearbyRadius, limitSheet]);
  /** Changing the radius also zooms the map so the whole circle is in view. */
  const setNearbyRadius = useCallback((km: number) => {
    setNearbyRadiusState(km);
    try { localStorage.setItem('ogm.nearbyRadius', String(km)); } catch { /* ignore */ }
    centerOnMe(km);
  }, [centerOnMe]);
  const startLocating = useCallback(() => {
    centerOnFix.current = true;
    startGeo();
  }, [startGeo]);
  /** Map button: start tracking, or (when already tracking) re-centre; either way show the Near me list. */
  const onLocate = useCallback(() => {
    setTab('nearby');
    setSelectedId(null);
    setCompanyId(null);
    setOverlay(null);
    setPanelOpen(true);
    if (geo.status === 'on' || geo.status === 'asking') {
      if (geo.status === 'on') centerOnMe();
    } else startLocating();
  }, [geo.status, centerOnMe, startLocating, setPanelOpen]);
  useEffect(() => {
    if (!geo.location || !centerOnFix.current) return;
    centerOnFix.current = false;
    // near me is about infrastructure: from Energy & trade or the timeline back to Oil & gas
    setLayers((l) => (l.lens === 'energy' || l.lens === 'history' ? { ...l, lens: 'oilgas' } : l));
    centerOnMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo.location]);
  const pickNearby = useCallback(
    (item: NearbyItem) => {
      const need = toggleOf(item.kind);
      setLayerOn(need, true);
      if (need === 'discoveries') setLayerOn('fields', true);
      clicked.current = { ...item.props, region: item.region }; // shown at once; the lookup with all properties follows
      pick(item.id);
    },
    [pick, setLayerOn],
  );

  // a saved tanker on Mine needs its latest position even with the Tankers layer off
  const ais = useVessels(mapLayers.tankers.on || (tab === 'mine' && minesHas('vessel')));
  const vesselMmsi = selectedId?.startsWith('ais-') ? Number(selectedId.slice(4)) : null;
  const selected = selectedId
    ? ((index.current.get(selectedId)?.properties as BaseProps | undefined) ??
      (clicked.current?.id === selectedId ? clicked.current : undefined) ??
      // a shared link to a ship (?id=ais-<mmsi>)
      (vesselMmsi != null ? ({ id: selectedId, kind: 'vessel', name: `MMSI ${vesselMmsi}`, country: '' } as BaseProps) : undefined))
    : undefined;

  // --- Mine: the ☆ in fact boxes, and opening what was saved ------------------------------------------
  const fieldOe12 = useMemo(() => new Map((allFieldRows ?? []).map((r) => [r.id, Number(r.oe12) || 0])), [allFieldRows]);
  const fieldCountry = useMemo(() => new Map((allFieldRows ?? []).map((r) => [r.id, r.country])), [allFieldRows]);
  const mineLive: MineLive = {
    fieldOe12: (id) => (allFieldRows ? fieldOe12.get(id) : undefined),
    companyEquity: (id) => allCompanies?.companies.find((c) => c.id === id)?.equity12,
    vessel: (m) => (ais.data ? ais.data.vessels.find((v) => v.m === m) : null),
  };
  /** the ☆ Save button; `onSave` runs when it saves (not when it removes) */
  const star = (item: Omit<SavedItem, 'added'>, what: string, onSave?: () => void) => {
    const saved = mine.isSaved(item.kind, item.id);
    return <StarButton saved={saved} onToggle={() => { mine.toggle(item); if (!saved) onSave?.(); }} what={what} />;
  };
  /** ☆ Save and 🔗 Share side by side, at the head of a fact box, profile or report */
  const saveShare = (starBtn: ReactNode, target: ShareTarget, name: string, what: string, sub?: string) => (
    <span className="head-actions">
      {starBtn}
      <ShareButton target={target} name={name} sub={sub} what={what} />
    </span>
  );
  useEffect(() => {
    if (!snapWanted || !allFieldRows) return;
    // a copy: the update runs after the set is cleared
    fillMine(new Set(snapsWaiting.current), (id) => fieldOe12.get(id));
    snapsWaiting.current.clear();
    setSnapWanted(false);
  }, [snapWanted, allFieldRows, fieldOe12, fillMine]);
  const featureStar = (p: BaseProps) => {
    const f = index.current.get(p.id);
    const snap = p.kind === 'field' ? fieldOe12.get(p.id) : undefined;
    const waitForSnap = p.kind === 'field' && snap == null;
    const what = KIND_NAMES[p.kind]?.toLowerCase() ?? 'feature';
    const sub = [KIND_NAMES[p.kind] ?? p.kind, p.country ? countryName(String(p.country)) : ''].filter(Boolean).join(', ');
    return saveShare(star({
      kind: 'feature', id: p.id, name: niceName(p.name), fk: p.kind,
      sub: [KIND_NAMES[p.kind] ?? p.kind, p.country].filter(Boolean).join(' · '),
      ...(typeof p.region === 'string' ? { region: p.region } : {}),
      ...(p.country ? { country: String(p.country) } : {}),
      ...(f ? { bbox: bbox(f.geometry) } : {}),
      ...(snap != null ? { snap } : {}),
    }, what, waitForSnap ? () => { snapsWaiting.current.add(p.id); setSnapWanted(true); } : undefined), { id: p.id }, niceName(p.name), what, sub);
  };
  const vesselStar = (mmsi: number) => {
    const v = ais.data?.vessels.find((x) => x.m === mmsi);
    const name = v?.n ?? `MMSI ${mmsi}`;
    const sub = v ? VESSEL_LABELS[v.c].replace(/s$/, '') : undefined;
    return saveShare(star({ kind: 'vessel', id: String(mmsi), name, ...(sub ? { sub } : {}) }, 'tanker'), { id: `ais-${mmsi}` }, name, 'tanker', sub);
  };
  /** Open a saved item the way search would. */
  const openSaved = (item: SavedItem) => {
    if (item.kind === 'feature') {
      // the lens it belongs to, then the feature – with its box when it was saved with one, else once its lookup is in
      const entry = savedEntry(item) as PickEntry;
      showLayerOf(entry.kind);
      pick(item.id, entry);
    } else if (item.kind === 'company') pickCompany(item.id);
    // a country: its report (Show on map there puts it in focus; back returns to Mine)
    else if (item.kind === 'country') openReport(item.id);
    else if (item.kind === 'vessel') {
      setLayerOn('ships', true);
      clicked.current = null;
      setSelectedId(`ais-${item.id}`);
      setPanelOpen(true);
      limitSheet('half');
      const v = ais.data?.vessels.find((x) => x.m === Number(item.id));
      if (v) {
        const [lon, lat] = estimatePosition(v, Date.now() / 1000);
        setFlyTo({ bbox: [lon, lat, lon, lat], key: Date.now(), zoom: 9 });
      }
    } else if (item.bbox) {
      limitSheet('half');
      setFlyTo({ bbox: item.bbox, key: Date.now(), zoom: 8 });
    }
  };

  /** World energy settings; the two map switches (countries, trade flows) are lens switches like the others. */
  const setWorld = useCallback(
    (patch: Partial<WorldLayers>) =>
      setLayers((l) => {
        const { countries, flows, ...rest } = patch;
        let extra = l.extra;
        if (countries != null) extra = setToggle(l.lens, extra, 'countries', countries);
        if (flows != null) extra = setToggle(l.lens, extra, 'flows', flows);
        return { ...l, extra, world: { ...l.world, ...rest } };
      }),
    [],
  );
  const showWorld = useCallback(() => setFlyTo(worldFly()), []);
  /** Fly to a country's outline (or, for far-flung ones, its label point). */
  const flyToCountry = useCallback((code: string) => {
    loadCountryOutlines()
      .then((fc) => {
        const f = fc.features.find((x) => x.properties.code === code);
        if (!f) return;
        const b = bbox(f.geometry);
        // far-flung territories (France, USA, Russia across the antimeridian) make the outline bbox useless
        const wide = b[2] - b[0] > 100;
        setFlyTo({ bbox: wide ? [f.properties.lx, f.properties.ly, f.properties.lx, f.properties.ly] : b, key: Date.now(), zoom: wide ? 3.5 : undefined });
      })
      .catch(() => undefined);
  }, []);
  /**
   * Country picked on the map, in the Countries list or in search: open its detail and fly there. From the
   * map and the list the choropleth is switched on; from search the map stays as it is.
   */
  const pickCountry = useCallback(
    (code: string | null, fly = false, showChoropleth = true) => {
      setTab('explore');
      setLayers((l) => (l.lens === 'energy' ? l : { ...l, lens: 'energy' }));
      setCountryCode(code);
      setSelectedId(null);
      setCompanyId(null);
      setOverlay(null);
      setPanelOpen(true);
      if (!code) return;
      if (showChoropleth) setLayerOn('countries', true);
      if (!fly) return;
      limitSheet('half');
      flyToCountry(code);
    },
    [setPanelOpen, limitSheet, flyToCountry, setLayerOn],
  );
  /**
   * Country picked in search: its infrastructure in focus on the map, Explore with its numbers. Search names
   * countries by ISO3 (energy data), the infrastructure by ISO2 – matched by name. A country without any
   * infrastructure in the data opens its energy panel instead.
   */
  const iso2ByIso3 = useMemo(() => {
    const byName = new Map(countryOptions.map((o) => [o.name.toLowerCase(), o.code]));
    const out = new Map<string, string>(Object.entries(ISO3_EXCEPTIONS));
    for (const c of countryData?.countries ?? []) {
      const iso2 = byName.get(c.name.toLowerCase());
      if (iso2 && !out.has(c.code)) out.set(c.code, iso2);
    }
    return out;
  }, [countryOptions, countryData]);
  /** official statistics (EIA) for Explore's start page: the world, or a country of the place */
  const placeEnergy = useMemo(() => {
    const world = countryData?.world;
    if (!world) return null; // data from before the volumes: the panel shows the sum of the fields
    const source = 'EIA';
    if (place.where === 'world') return { place: world, world, source };
    if (!place.where.startsWith('c:')) return null;
    const iso2 = place.where.slice(2);
    const e = countryData.countries.find((c) => iso2ByIso3.get(c.code) === iso2) ?? null;
    return e ? { place: e, world, source } : null;
  }, [countryData, place.where, iso2ByIso3]);
  const focusIso3 = focusCountry ? [...iso2ByIso3].find(([, v]) => v === focusCountry)?.[0] ?? null : null;
  /** official production per country (ISO2, kboe/d, like for like with the fields) – what the field numbers are checked against */
  const fieldRatios = useMemo(() => {
    if (!countryData || !allFieldRows) return null;
    const official = new Map<string, number>();
    for (const c of countryData.countries) {
      const iso2 = iso2ByIso3.get(c.code), o = officialProduction(c, countryData.world);
      if (iso2 && o) official.set(iso2, o.fieldBasisKboed);
    }
    return countryRatios(allFieldRows, official);
  }, [countryData, allFieldRows, iso2ByIso3]);
  const checkOf = (rows: BrowseRow[] | null) => (rows && fieldRatios ? deviationText(deviatingCountries(rows, fieldRatios), countryName) : '');
  const focusOnCountry = useCallback(
    (iso3: string) => {
      const code = iso2ByIso3.get(iso3);
      if (!code || !countryOptions.some((o) => o.code === code)) {
        pickCountry(iso3, true, false);
        return;
      }
      setPlaceState({ where: `c:${code}` });
      setBrowse(null);
      setCompanyId(null);
      setSelectedId(null);
      setOverlay(null);
      setTab('explore');
      // its infrastructure: from Energy & trade or the timeline back to Oil & gas
      setLayers((l) => (l.lens === 'energy' || l.lens === 'history' ? { ...l, lens: 'oilgas' } : l));
      setPanelOpen(true);
      limitSheet('half');
      // to where its fields are – the outline would take in Svalbard, Alaska or overseas territories
      const box = coreBox(searchEntriesRef.current.filter((e) => e.kind === 'field' && e.country === code).map((e) => e.bbox));
      if (box) setFlyTo({ bbox: box, key: Date.now() });
      else flyToCountry(iso3);
    },
    [setPanelOpen, limitSheet, flyToCountry, iso2ByIso3, countryOptions, pickCountry],
  );
  const flyRegion = useCallback((id: string) => {
    limitSheet('half');
    setFlyTo({ bbox: regionById(id).bbox, key: Date.now() });
  }, [limitSheet]);

  // --- Explore lists ------------------------------------------------------------------------------
  /** where the list was scrolled when a row was opened – restored on "← back" */
  const listScroll = useRef<number | null>(null);
  const onPickRow = useCallback((kind: 'field' | 'discovery' | 'facility' | 'pipeline', r: BrowseRow) => {
    listScroll.current = sheet.scrollRef.current?.scrollTop ?? 0;
    pick(r.id, { id: r.id, name: r.name, kind, region: r.region ?? '', bbox: [r.lon, r.lat, r.lon, r.lat], country: r.country ?? '', sub: '', weight: 0, key: '' });
  }, [pick, sheet.scrollRef]);
  useLayoutEffect(() => {
    if (selectedId || listScroll.current == null || !sheet.scrollRef.current) return;
    sheet.scrollRef.current.scrollTop = listScroll.current;
    listScroll.current = null;
  }, [selectedId, sheet.scrollRef]);
  /** A list's place on the map: a country's infrastructure in focus, a basin framed. */
  const showPlace = useCallback((where: string) => {
    limitSheet('half');
    if (where.startsWith('c:')) {
      const code = where.slice(2);
      setCompanyId(null);
      const pts = browseFile && browseFile !== 'missing' ? rowsOf(browseFile, 'fields').filter((f) => f.country === code).map((f) => [f.lon, f.lat, f.lon, f.lat] as [number, number, number, number]) : [];
      const box = coreBox(pts.length ? pts : searchEntriesRef.current.filter((e) => e.kind === 'field' && e.country === code).map((e) => e.bbox));
      if (box) setFlyTo({ bbox: box, key: Date.now() });
    } else if (where.startsWith('b:')) {
      const b = basins?.basins.find((x) => x.id === where.slice(2));
      if (b) setFlyTo({ bbox: b.bbox, key: Date.now() });
    }
  }, [browseFile, basins, limitSheet]);
  // a list link with a place but no #map= position (typed by hand): to the place once its data is in
  const placeOnLoad = useRef(!/map=/.test(location.hash) && /^[cb]:/.test(place.where) ? place.where : null);
  useEffect(() => {
    const where = placeOnLoad.current;
    if (!where || (where.startsWith('c:') ? !browseFile : !basins)) return;
    placeOnLoad.current = null;
    showPlace(where);
  }, [browseFile, basins, showPlace]);
  /** The panel's place: a country or basin is framed on the map (a country in focus), the map area is a snapshot. */
  const setPlace = useCallback((where: string) => {
    setOverviewRegion(null);
    setPlaceState(where === 'view' ? viewPlace(viewRef.current?.bounds, filteredRef.current) : { where });
    if (where.startsWith('c:') || where.startsWith('b:')) showPlace(where);
  }, [showPlace]);
  // --- Country report ----------------------------------------------------------------------------
  /** the report's place: a country's or a basin's rows */
  const inReport = useCallback((f: BrowseRow) => (reportKey?.kind === 'basin' ? f.basin === reportKey.id : f.country === reportKey?.id), [reportKey?.kind, reportKey?.id]);
  const reportFields = useMemo(() => (reportKey && allFieldRows ? allFieldRows.filter(inReport) : null), [reportKey, allFieldRows, inReport]);
  const reportDiscoveries = useMemo(() => (reportKey && browseFile && browseFile !== 'missing' ? rowsOf(browseFile, 'discoveries').filter(inReport) : []), [reportKey, browseFile, inReport]);
  const reportBasis = useMemo(() => {
    if (!reportFields) return '';
    const regions = [...new Set(reportFields.filter((f) => Number(f.oe12) > 0).map((f) => String(f.region ?? '')).filter(Boolean))];
    return regions.length ? dataBasis(regions, REGION_SOURCES).text : '';
  }, [reportFields]);
  const reportOfficial = useMemo(() => {
    if (reportKey?.kind !== 'country' || !countryData) return null;
    return officialProduction(countryData.countries.find((c) => iso2ByIso3.get(c.code) === reportKey.id), countryData.world);
  }, [reportKey?.kind, reportKey?.id, countryData, iso2ByIso3]);
  /** the report's production history: undefined while loading, null when the file has no series for it */
  const reportHistory = useMemo(() => {
    if (reportKey?.kind !== 'country') return null;
    if (historyError) return null;
    if (!historyData || !countryData) return undefined;
    const iso3 = [...iso2ByIso3].find(([, v]) => v === reportKey.id)?.[0];
    return (iso3 && historyData.countries.find((c) => c.code === iso3)) || null;
  }, [reportKey?.kind, reportKey?.id, historyData, historyError, countryData, iso2ByIso3]);
  /** Open the report of a country (ISO2) or a basin (b:<id>). */
  const openReport = useCallback((key: string) => {
    setMapMenu(null);
    setReport(key);
  }, []);
  const closeReport = useCallback(() => goBack(() => setReport(null)), [goBack]);
  // a map area from a link: the map's bounds once the map has reported them
  useEffect(() => {
    if (place.where === 'view' && !place.viewBox && view) setPlaceState(viewPlace(view.bounds, filteredRef.current));
  }, [place, view]);

  const onSearchPick = useCallback((p: SearchPick) => {
    // infrastructure picked while its switch is off (a field from Energy & trade): to the lens it belongs to,
    // rather than one more change on top of a lens about something else
    if (p.type === 'feature') showLayerOf(p.entry.kind);
    else if (p.type === 'well') showLayerOf('', true);
    if (p.type === 'feature') pick(p.entry.id, p.entry);
    else if (p.type === 'well') pick(p.id);
    else if (p.type === 'company') pickCompany(p.entry.id, p.entry);
    else if (p.type === 'country') focusOnCountry(p.code);
    else if (p.type === 'region') {
      setTab('explore');
      setSelectedId(null);
      setOverlay(null);
      setPanelOpen(true);
      flyRegion(p.id);
    }
  }, [pick, pickCompany, focusOnCountry, flyRegion, setPanelOpen, showLayerOf]);

  const selectedRegion = selected && typeof selected.region === 'string' ? selected.region : (selectedId && regionOfId(selectedId)) || 'no';

  // If the user picks a feature on a layer that is hidden (e.g. a subsea template from a field's list),
  // make sure that layer is turned on.
  useEffect(() => {
    if (!selected) return;
    const need = toggleOf(selected.kind);
    setLayerOn(need, true);
    if (need === 'discoveries') setLayerOn('fields', true);
    if (selected.kind === 'facility' && selected.active === false && !layers.showInactive) setLayers((l) => ({ ...l, showInactive: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id]);

  /** Phones: a sheet of its own over the panel (the map stays visible above). Desktop: a drop-down on the map. */
  const layersOpen = mobile ? overlay === 'layers' : layersOpenDesktop;
  const toggleLayers = () => {
    if (!mobile) setLayersOpenDesktop((o) => !o);
    else setOverlay((o) => (o === 'layers' ? null : 'layers'));
  };
  const toggleSettings = () => setMenuOpen((o) => !o);
  // one-key shortcuts (lib/shortcutsCore): the handler is read through a ref, so it always sees this render
  const onShortcut = useRef<(e: KeyboardEvent) => void>(() => undefined);
  onShortcut.current = (e) => {
    const target = e.target as HTMLElement | null;
    const inField = !!target?.closest('input, select, textarea, [contenteditable], [role=dialog]');
    const action = shortcutAction({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, inField });
    if (!action || (touring && action !== 'tour') || report) return;
    if (action === 'full') {
      if (!canFull) return;
      e.preventDefault();
      toggleFull();
      return;
    }
    e.preventDefault();
    // these are on the map, under the full page
    if (full && (action === 'search' || action === 'layers' || action === 'tour')) closeFull();
    if (action === 'search') (document.querySelector('.topbar input') as HTMLInputElement | null)?.focus();
    else if (action === 'tour') (touring ? endTour() : startTour());
    else if (action === 'layers') toggleLayers();
    else if (action === 'help') setHelpOpen(true);
    else if (mobile) openTab(action);
    else railTab(action);
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => onShortcut.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  // phones: the old ?tab=settings link (and the gear) open the More tab
  useEffect(() => {
    if (mobile && menuOpen) {
      setMenuOpen(false);
      setTab('more');
      setSelectedId(null);
    }
  }, [mobile, menuOpen]);
  const overview = !!basins?.basins.length && !historyOn && mapLayers.mode !== 'world' && mapLayers.visible.bubbles && clusteredView(mapLayers, !!focus);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeAbout = useCallback(() => goBack(() => setAboutOpen(false)), [goBack]);
  /** What the panel's "←" goes back to (what a right swipe does on the phone); null on a page without one. */
  const panelParent: (() => void) | null = selected ? () => setSelectedId(null)
    : tab === 'companies' && company ? () => setCompanyId(null)
    : tab === 'explore' && lens === 'oilgas' && overviewRegion ? () => setOverviewRegion(null)
    : tab === 'explore' && lens === 'oilgas' && browse ? () => setBrowse(null)
    : tab === 'explore' && lens === 'energy' && countryCode ? () => pickCountry(null)
    : null;
  useSwipeBack(sheet.scrollRef, {
    enabled: mobile && sheet.snap !== 'peek' && !!panelParent && !overlay,
    onBack: () => { if (panelParent) goBack(panelParent); },
  });
  const overlayShown = false;
  const placeBar = (
    <PlaceBar
      place={place}
      label={placeName}
      basis={placeBasis}
      countries={countryOptions}
      basins={basins}
      onPlace={setPlace}
      onShow={place.where === 'world' || place.where === 'view' ? undefined : () => { if (full) closeFull(); showPlace(place.where); }}
      onAbout={() => setAboutOpen(true)}
      moved={areaMoved}
      onUseArea={() => setPlace('view')}
    />
  );
  /** a country or basin has its own report: that is its full page */
  const placeReport = tab === 'explore' && lens === 'oilgas' && !browse && !overviewRegion && !selectedId && /^[cb]:/.test(place.where) ? (place.where.startsWith('c:') ? place.where.slice(2) : place.where) : null;
  const toggleFull = () => {
    if (full) {
      closeFull();
      // the map again, with what the page was about in view
      const f = selectedId ? index.current.get(selectedId) : undefined;
      if (f) setFlyTo({ bbox: bbox(f.geometry), key: Date.now() });
    } else if (placeReport) openReport(placeReport);
    else openFull();
  };
  const onEscape = useRef<() => void>(() => undefined);
  onEscape.current = () => {
    if (full && !report && !aboutOpen && !helpOpen && !menuOpen && !document.querySelector('.lightbox')) toggleFull();
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onEscape.current(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  const fullButton = canFull ? <FullButton full={full} onToggle={toggleFull} /> : null;
  /** the producing fields in view: from the browse index (data from before it: from the tiles); null: not counted yet */
  const inView = useMemo(() => {
    if (!view) return null;
    if (allFieldRows) return viewTotals(allFieldRows, view.bounds, { countries: layers.countries, country: company ? null : focusCountry, shares: companyShares });
    return browseFile === 'missing' ? view : null;
  }, [view, allFieldRows, browseFile, layers.countries, company, focusCountry, companyShares]);
  const panelTitle = selected ? null : tab === 'explore' ? LENS_TITLES[lens] : TAB_LABELS[tab];

  return (
    <div
      ref={sheet.rootRef}
      className={`app theme-${layers.basemap}${touring ? ' touring' : ''}${historyOn ? ' has-timeline' : ''}${mobile ? ` is-mobile sheet-${sheet.snap}` : ''}${!mobile && panelOpen ? ' panel-open' : ''}${full ? ' panel-full' : ''}${wide ? ' panel-wide' : ''}${!mobile && layersOpenDesktop ? ' layers-open' : ''}`}
      style={(mobile ? { '--sheet-h': `${sheet.height}px` } : { '--map-left': `${leftInset}px`, '--panel-w': `${panelW}px` }) as unknown as React.CSSProperties}
    >
      <MapView
        initialBounds={initialBounds}
        initialZoom={phonePortrait() && initialBounds[0] === initialBounds[2] ? PHONE_WORLD.zoom : undefined}
        leftInset={leftInset}
        onView={setView}
        extras={activeExtras}
        disabledSources={disabledSources}
        tilesUrl={{ atlas: tileIndex ? tilesUrl(tileIndex) : null, wells: tileIndex ? tilesUrl(tileIndex, 'wells') : null }}
        basins={basins}
        layers={mapLayers}
        selectedId={selectedId}
        onSelect={select}
        onPickCountry={(code) => pickCountry(code)}
        selectedCountry={lens === 'energy' ? countryCode : null}
        flyTo={flyTo}
        onHover={setHover}
        companyShares={companyShares}
        focus={focus}
        history={historyOn && historyData ? { data: historyData, year: hist.year, fuel: hist.fuel, eventId: activeEvent?.id ?? null } : null}
        onPickEvent={pickEvent}
        dataVersion={dataVersion}
        vessels={ais.data}
        // the history timeline floats above the sheet: flights keep their target clear of both
        // touring, the sheet is hidden: only the caption at the bottom of a phone's screen covers the map
        bottomInset={mobile ? (touring ? TOUR_CAPTION_H : sheet.height + (historyOn ? 72 : 0)) : 0}
        userLocation={geo.location}
        locateStatus={geo.status}
        onLocate={onLocate}
        onToggleImagery={toggleImagery}
        heading={geo.location ? compass.heading : null}
        onContextMenu={touring ? undefined : setMapMenu}
        onUserMove={closeMapMenu}
        nearbyCircle={tab === 'nearby' && geo.location ? { lon: geo.location.lon, lat: geo.location.lat, km: nearbyRadius } : null}
      />

      {tileProblem && (
        <div className="tiles-missing" role="status">
          {tileProblem === 'not-built' ? (
            <>Map data not built yet – run <code>npm run data:tiles</code> (the deploy workflow does this automatically).</>
          ) : (
            <>
              <span>Could not load the map data. Trying again …</span>
              <button className="btn" onClick={() => window.location.reload()}>Try again</button>
            </>
          )}
        </div>
      )}

      {!mobile && (
        <nav className="rail" aria-label="Main">
          <button className="rail-logo" onClick={() => railTab('explore')} title="Crude Atlas – the world's oil & gas, on one map" aria-label="Crude Atlas">
            <Logo size={30} />
          </button>
          {TABS.map((t) => {
            const here = tabShown(t);
            const on = panelOpen && here && !overlayShown && !selected;
            return (
              <button key={t} className={`rail-btn${on ? ' on' : ''}${here && panelOpen ? ' current' : ''}`} onClick={() => railTab(t)} title={TAB_HINTS[t]} aria-pressed={on}>
                {TAB_ICONS[t]}
                <span>{TAB_LABELS[t]}</span>
              </button>
            );
          })}
          <span className="rail-sep" aria-hidden />
          <button className="rail-btn" onClick={startTour} disabled={stops.length < 2} title="Tour: the world's largest oil & gas basins, one after another (T)">
            <TourIcon />
            <span>Tour</span>
          </button>
          <button className={`rail-btn${historyShown && panelOpen && !overlayShown && !selected ? ' on' : ''}`} onClick={openHistory} title="History: a century and a half of oil and gas, year by year" aria-pressed={historyShown && panelOpen && !overlayShown && !selected}>
            <HistoryIcon />
            <span>History</span>
          </button>
          <button className={`rail-btn rail-bottom${menuOpen ? ' on' : ''}`} onClick={toggleSettings} title="Settings, feedback and about the data" aria-expanded={menuOpen}>
            <GearIcon />
            <span>Settings</span>
          </button>
        </nav>
      )}

      <div className="topbar">
        <Search
          entries={searchEntries}
          loadingMore={searchMoreLoading}
          wells={wells}
          countries={countryData?.countries ?? []}
          hiddenSources={disabledSources}
          countryFilter={layers.countries}
          onPick={onSearchPick}
          placeholder={mobile ? 'Fields, companies, countries…' : undefined}
          jumps={jumps}
          onJump={(j) => { setBrowse(null); setPlace(`b:${j.id}`); }}
          onFocus={() => {
            setSearchWanted(true);
            if (mapLayers.visible.wellbores) ensureLookups(ALL_REGION_IDS.filter((r) => tileIndex && `${r}.wells` in tileIndex.lookupBytes), true).catch(() => undefined);
          }}
        />
        <LensChips state={layers} onLens={setLens} />
        {company && (
          <div className="focus-chip">
            <button className="chip-link" onClick={() => pickCompany(company.id)} title="Company profile">
              <b>{company.short}</b>
            </button>
            <span className="chip-more">
              {' '}· {company.fields.length} field{company.fields.length === 1 ? '' : 's'} · {fmtKboed(msm3ToKboed(company.equity12, 365))} equity
            </span>
            <button onClick={() => setCompanyId(null)} aria-label="Clear company focus" title="Show everything again">✕</button>
          </div>
        )}
        {!company && focusCountry && (
          <div className="focus-chip">
            <b className="chip-name">{countryName(focusCountry)}</b>
            <span className="chip-more"> · infrastructure in the country</span>{' '}
            {star({ kind: 'country', id: focusCountry, name: countryName(focusCountry), sub: 'Oil & gas infrastructure' }, 'country')}
            <ShareButton target={{ where: `c:${focusCountry}` }} name={countryName(focusCountry)} sub="Oil & gas infrastructure" what="country" />
            <button className="chip-link" onClick={() => openReport(focusCountry)}>Report ›</button>
            {focusIso3 && <button className="chip-link" onClick={() => pickCountry(focusIso3, false, false)} aria-label="Energy and trade">Energy<span className="chip-more"> &amp; trade</span> ›</button>}
            <button onClick={() => setPlace('world')} aria-label="Clear country focus" title="Show everything again">✕</button>
          </div>
        )}
        {/* phones: the year and the way back are in the timeline */}
        {!focus && historyOn && !mobile && (
          <div className="focus-chip">
            <b>History · {hist.year}</b>{' '}
            <span className="chip-more">{hist.year < timelineTo ? '· only infrastructure dated to this year or earlier is shown' : '· present day'}</span>
            <button onClick={() => setLens('oilgas')} aria-label="Back to today" title="Back to today">✕</button>
          </div>
        )}
      </div>

      <aside className={`sidebar ${panelOpen ? 'open' : 'closed'}${selected ? ' has-detail' : ''}${overlayShown ? ' has-overlay' : ''}`} aria-hidden={!panelOpen}>
        {mobile ? (
          <>
            <div className="sheet-handle" {...sheet.handleProps} role="button" aria-label="Resize panel" title="Drag or tap to resize">
              <span />
            </div>
            <div className="toolbar">
              <div className="tabs" role="tablist">
                {MOBILE_TABS.map((t) => (
                  <button key={t} role="tab" aria-selected={tabShown(t) && !overlayShown} className={tabShown(t) && !overlayShown ? 'on' : ''} onClick={() => openTab(t)} title={TAB_HINTS[t]}>
                    {TAB_ICONS[t]}
                    <span>{TAB_LABELS[t]}</span>
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          panelTitle && (
            <div className="panel-head">
              <span className="panel-title">{panelTitle}</span>
              <span className="head-actions">
                {fullButton}
                <button className="panel-close" onClick={() => setPanelOpenDesktop(false)} aria-label="Close panel" title="Close panel">✕</button>
              </span>
            </div>
          )
        )}
        <div className="panel-scroll" ref={sheet.scrollRef}>
          {selected?.kind === 'vessel' && vesselMmsi != null ? (
            <VesselDetail
              mmsi={vesselMmsi}
              data={ais.data}
              backLabel={tab === 'explore' && lens === 'oilgas' && browseList ? queryTitle(browseList, basins) : tab === 'explore' ? LENS_TITLES[lens] : TAB_LABELS[tab]}
              onClose={() => goBack(() => setSelectedId(null))}
              onPickSite={(id) => pick(id)}
              onFly={(lon, lat) => { if (full) closeFull(); limitSheet('half'); setFlyTo({ bbox: [lon, lat, lon, lat], key: Date.now(), zoom: 9 }); }}
              star={<span className="head-actions">{vesselStar(vesselMmsi)}{fullButton}</span>}
            />
          ) : selected ? (
            <FeatureDetail wide={wide} star={<span className="head-actions">{featureStar(selected)}{fullButton}</span>} props={selected} region={selectedRegion} index={index.current} onPick={pick} onPickCompany={pickCompany} onClose={() => goBack(() => setSelectedId(null))} backLabel={tab === 'explore' && lens === 'oilgas' && browseList ? queryTitle(browseList, basins) : tab === 'explore' ? LENS_TITLES[lens] : TAB_LABELS[tab]} />
          ) : tab === 'more' ? (
            <div className="panel-body more-tab">
              <MoreMenu basemap={layers.basemap} onBasemap={(basemap) => setLayers((l) => ({ ...l, basemap }))} onAboutData={() => setAboutOpen(true)} onTour={stops.length >= 2 ? startTour : undefined} onHistory={openHistory} />
            </div>
          ) : tab === 'explore' && lens === 'history' ? (
            <History data={historyData} error={historyError} state={hist} event={activeEvent} onChange={patchHist} onPickEvent={pickEvent} onShowField={(id) => pick(id)} />
          ) : tab === 'mine' ? (
            <>
              <MineSwitch view="mine" count={mine.items.length} onSaved={() => undefined} onNear={onLocate} />
              <Mine items={mine.items} live={mineLive} onOpen={openSaved} onRemove={(item) => mine.remove(item.kind, item.id)} />
            </>
          ) : tab === 'nearby' ? (
            <>
            <MineSwitch view="nearby" count={mine.items.length} onSaved={() => openTab('mine')} onNear={onLocate} />
            <Nearby
              basins={basins}
              status={geo.status}
              location={geo.location}
              error={geo.error}
              onStart={startLocating}
              onStop={geo.stop}
              onCenter={() => centerOnMe()}
              onPick={pickNearby}
              dataVersion={dataVersion}
              radius={nearbyRadius}
              onRadius={setNearbyRadius}
              compass={compass}
              alertKm={alertKm}
              onAlertKm={setAlertKm}
            />
            </>
          ) : tab === 'explore' && lens === 'energy' ? (
            <Countries
              data={countryData}
              error={countryDataError}
              selected={countryCode}
              onSelect={(code) => (code ? pickCountry(code, true) : goBack(() => pickCountry(null)))}
              world={mapLayers.world}
              onWorldChange={setWorld}
              onShowWorld={() => { if (full) closeFull(); showWorld(); }}
            />
          ) : tab === 'explore' && lens === 'emissions' ? (
            <Emissions
              view={view}
              flaring={mapLayers.visible.flaring}
              emissions={mapLayers.visible.emissions}
              totals={tileIndex?.totals}
              onPick={(src, kind) => pick(src.id, { id: src.id, name: src.name, kind, region: src.region ?? '', bbox: [src.lon, src.lat, src.lon, src.lat], country: src.country ?? '', sub: '', weight: src.value, key: '' })}
            />
          ) : tab === 'companies' ? (
            company ? (
              <CompanyDetail star={saveShare(star({ kind: 'company', id: company.id, name: company.name, sub: `${company.fields.length} field${company.fields.length === 1 ? '' : 's'}`, snap: company.equity12 }, 'company'), { company: company.id }, company.name, 'company', 'Company')} company={company} wide={wide} countries={wide ? companyCountries(company, fieldCountry).map((x) => ({ ...x, name: countryName(x.code) })) : []} rank={rankById.get(company.id) ?? 99} onBack={() => goBack(() => setCompanyId(null))} onPickField={pick} />
            ) : (
              <>
              {placeBar}
              <CompanyList
                ranked={companiesRanked}
                placeName={placeName}
                world={place.where === 'world'}
                basis={placeBasis}
                metrics={metricsFor(place.where, placeFields)}
                cutoff={allCompanies?.cutoff ?? ''}
                note={allCompanies?.note ?? ''}
                onPick={(id) => pickCompany(id)}
              />
              </>
            )
          ) : tab === 'explore' && lens === 'oilgas' ? (
            <>
              {placeBar}
              {overviewRegion ? (
                <Overview summary={summaries[overviewRegion] ?? null} onPick={pick} onBack={() => goBack(() => setOverviewRegion(null))} backLabel={placeName} onShowOnMap={() => { if (full) closeFull(); flyRegion(overviewRegion); }} />
              ) : browseList ? (
                <Browse
                  query={browseList}
                  onQuery={(q) => {
                    if (!q) return goBack(() => setBrowse(null));
                    setBrowse(q);
                    sheet.scrollRef.current?.scrollTo({ top: 0 });
                  }}
                  index={browseFile}
                  basins={basins}
                  countries={countryOptions}
                  companies={allCompanies}
                  onPickRow={onPickRow}
                  onPickCompany={(id) => pickCompany(id)}
                  onPlace={(where) => { setPlace(where); setBrowse(null); }}
                />
              ) : (
                <PlaceSummary
                  place={place}
                  fields={browseFile === 'missing' ? 'missing' : placeFields}
                  worldTotal={worldTotal}
                  energy={placeEnergy}
                  check={place.where.startsWith('c:') ? '' : checkOf(placeFields)}
                  official={official ? { label: official.label, onOpen: () => setOverviewRegion(official.region) } : null}
                  onReport={place.where.startsWith('c:') ? () => openReport(place.where.slice(2)) : place.where.startsWith('b:') ? () => openReport(place.where) : undefined}
                  onPickField={(r) => onPickRow('field', r)}
                  onAllFields={() => setBrowse({ what: 'fields', where: place.where, sort: 'oe12' })}
                  onAllCompanies={() => openTab('companies')}
                  onQuery={(q) => { setBrowse(q); sheet.scrollRef.current?.scrollTo({ top: 0 }); }}
                  nearMe={mobile && !nearPromptDismissed && geo.status === 'off' ? (
                    <div className="near-prompt">
                      <span className="near-prompt-text">📍 Fields and platforms near you</span>
                      <button className="btn small primary" onClick={() => { dismissNearPrompt(); onLocate(); }}>Show</button>
                      <button className="near-prompt-x" onClick={dismissNearPrompt} aria-label="Not now" title="Not now">✕</button>
                    </div>
                  ) : null}
                  banner={countryFilter ? (
                    <div className="country-banner">
                      <div><b>{countryFilter.names.length <= 3 ? countryFilter.names.join(', ') : `${countryFilter.names.length} countries`}</b></div>
                      <div className="small muted">The map shows only these countries (Layers → Filters).</div>
                      <button className="link-btn small" onClick={() => setLayers((l) => ({ ...l, countries: [] }))}>Show all countries</button>
                    </div>
                  ) : null}
                />
              )}
            </>
          ) : null}
        </div>
        {!mobile && panelOpen && !full && <PanelResizer width={panelW} rootRef={sheet.rootRef} onWidth={setPanelW} onFull={() => { if (canFull) openFull(); }} />}
      </aside>

      {reportKey && (
        <PlaceReport
          key={report ?? ''}
          kind={reportKey.kind}
          name={reportKey.kind === 'basin' ? basins?.basins.find((b) => b.id === reportKey.id)?.name ?? reportKey.id : countryName(reportKey.id)}
          basis={reportBasis}
          fields={browseFile === 'missing' ? 'missing' : reportFields}
          discoveries={reportDiscoveries}
          history={reportHistory}
          official={reportOfficial}
          check={reportKey.kind === 'basin' ? checkOf(reportFields) : ''}
          historySource={historyData ? historyData.source : ''}
          basinName={(id) => basins?.basins.find((b) => b.id === id)?.name ?? id}
          countryName={countryName}
          star={(() => {
            const basin = reportKey.kind === 'basin';
            const name = basin ? basins?.basins.find((b) => b.id === reportKey.id)?.name ?? reportKey.id : countryName(reportKey.id);
            const sub = basin ? 'Basin report' : 'Country report';
            const share = <ShareButton target={{ report: report ?? '' }} name={name} sub={sub} what={basin ? 'basin report' : 'country report'} />;
            return basin ? <span className="head-actions">{share}</span> : saveShare(star({ kind: 'country', id: reportKey.id, name, sub: 'Oil & gas infrastructure' }, 'country'), { report: report ?? '' }, name, 'country report', sub);
          })()}
          onPickField={(r) => { setReport(null); onPickRow(reportDiscoveries.includes(r) ? 'discovery' : 'field', r); }}
          onShowOnMap={() => {
            const where = `${reportKey.kind === 'basin' ? 'b' : 'c'}:${reportKey.id}`;
            setReport(null);
            setTab('explore');
            setLayers((l) => (l.lens === 'oilgas' ? l : { ...l, lens: 'oilgas' }));
            setPlace(where);
            setPanelOpen(true);
          }}
          onClose={closeReport}
        />
      )}

      <LayerControl state={layers} resolved={mapLayers} onChange={setLayers} open={layersOpen} onToggle={toggleLayers} inline={mobile} zoom={view?.zoom ?? null} countryOptions={countryOptions} ais={ais} counts={tileIndex?.counts} />
      {!tileProblem && <MapLegend company={!!company} layers={mapLayers} zoom={view?.zoom ?? null} overview={overview} history={historyOn} />}
      {!tileProblem && !touring && !historyOn && view && !(mobile && sheet.snap === 'full') && (
        <StatusLine
          compact={mobile || winW - leftInset < 760}
          producing={inView ? inView.producing : null}
          kboed={inView ? msm3ToKboed(inView.oe12, 365) : 0}
          official={viewOfficial}
          tankers={mapLayers.tankers.on && ais.data ? ais.data.vessels.length : null}
          aisAt={mapLayers.tankers.on && ais.data ? ais.data.generatedAt : null}
          onOpen={() => { setPlace('view'); setBrowse(null); openTab('explore'); }}
        />
      )}

      {historyOn && (
        <TimelineBar
          from={timelineFrom}
          to={timelineTo}
          state={hist}
          activeEventId={activeEvent?.id ?? null}
          onChange={patchHist}
          onPickEvent={pickEvent}
          onClose={() => setLens('oilgas')}
        />
      )}

      {proximity.alert && (
        <div className={`proximity-toast${proximity.alert.initial ? ' initial' : ''}`} role="status" key={proximity.alert.key}>
          <div className="proximity-text">
            {proximity.alert.initial ? (
              <>
                <b>Alerts on</b> · {proximity.alert.more + 1} field{proximity.alert.more ? 's' : ''}/platform{proximity.alert.more ? 's' : ''} already within {alertKm} km – you'll be told about new ones.
              </>
            ) : (
              <>
                {proximity.alert.item.inside ? 'You are above ' : 'Approaching '}
                <b>{proximity.alert.item.name}</b>
                {!proximity.alert.item.inside && ` · ${formatKm(proximity.alert.item.km)} ${proximity.alert.item.bearing != null ? compassPoint(proximity.alert.item.bearing) : ''}`}
                <div className="muted small">
                  {proximity.alert.item.detail}
                  {proximity.alert.more ? ` · +${proximity.alert.more} more` : ''}
                </div>
              </>
            )}
          </div>
          {!proximity.alert.initial && (
            <button className="btn small primary" onClick={() => { pickNearby(proximity.alert!.item); proximity.dismiss(); }}>Show</button>
          )}
          <button className="proximity-close" onClick={proximity.dismiss} aria-label="Dismiss">✕</button>
        </div>
      )}

      {/* over the map while touring: a click or tap anywhere ends the tour, and the map can't be dragged off course */}
      {tour && <div className="tour-catcher" onClick={endTour} aria-hidden />}
      {tour && stops[tour.i] && (
        <Tour
          stop={stops[tour.i]}
          index={tour.i}
          count={stops.length}
          playing={tour.playing}
          onPrev={() => setTour((x) => (x ? { ...x, i: stepTour(x.i, stops.length, -1) } : x))}
          onNext={() => setTour((x) => (x ? { ...x, i: stepTour(x.i, stops.length, 1) } : x))}
          onPlay={() => setTour((x) => (x ? { ...x, playing: !x.playing } : x))}
          onExit={endTour}
          onReport={stops[tour.i].world ? undefined : () => { const id = stops[tour.i].id; endTour(); openReport(`b:${id}`); }}
        />
      )}

      {mapMenu && !touring && (() => {
        const id = placeId(mapMenu.lat, mapMenu.lon);
        return (
          <MapMenu
            at={mapMenu}
            saved={mine.isSaved('place', id)}
            onSave={() => mine.toggle({ kind: 'place', id, name: formatLatLon(mapMenu.lat, mapMenu.lon), sub: 'Spot on the map', bbox: [mapMenu.lon, mapMenu.lat, mapMenu.lon, mapMenu.lat] })}
            onPick={(item) => { setMapMenu(null); pickNearby(item); }}
            onClose={closeMapMenu}
          />
        );
      })()}

      {hover && !touring && (
        <div className="hover-tip" style={{ left: hover.x + 14, top: hover.y + 14 }}>
          <b>{hover.name}</b>
          <div className="muted small">{hover.sub}</div>
        </div>
      )}

      {helpOpen && <Shortcuts onClose={() => setHelpOpen(false)} />}
      {menuOpen && (
        <SettingsMenu
          onShortcuts={() => setHelpOpen(true)}
          basemap={layers.basemap}
          onBasemap={(basemap) => setLayers((l) => ({ ...l, basemap }))}
          onAboutData={() => setAboutOpen(true)}
          onClose={closeMenu}
        />
      )}
      {aboutOpen && (
        <AboutData
          onClose={closeAbout}
          onDataRefreshed={onDataRefreshed}
          extras={extraSources}
          sources={layers.sources}
          onSources={(sources) => setLayers((l) => ({ ...l, sources }))}
        />
      )}
    </div>
  );
}

function bbox(g: GeoJSON.Geometry): [number, number, number, number] {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') {
      const [x, y] = c as number[];
      if (x < w) w = x;
      if (x > e) e = x;
      if (y < s) s = y;
      if (y > n) n = y;
    } else if (Array.isArray(c)) c.forEach(walk);
  };
  if (g.type === 'GeometryCollection') g.geometries.forEach((x) => walk('coordinates' in x ? x.coordinates : []));
  else walk(g.coordinates);
  return [w, s, e, n];
}

/**
 * The companies of several regions as one list, with every company merged into its group: "Equinor Energy
 * AS", "Equinor UK Limited" and "Equinor Canada" become one "Equinor". A field held by two members of a
 * group counts once, with their shares added.
 */
function mergeCompanies(files: CompaniesFile[]): CompaniesFile {
  const merged = new Map<string, Company & { byField: Map<string, Company['fields'][number]>; years: Map<number, number>; cutoffs: string[] }>();
  for (const file of files) {
    for (const company of file.companies) {
      const g = groupOf(company.name);
      if (!g.id) continue;
      let m = merged.get(g.id);
      if (!m) {
        m = { id: g.id, name: g.name, short: g.name, equity12: 0, operated12: 0, remainingNet: 0, operatedFields: 0, fields: [], yearly: [], members: [], byField: new Map(), years: new Map(), cutoffs: [] };
        merged.set(g.id, m);
      }
      m.cutoffs.push(file.cutoff);
      m.equity12 += company.equity12;
      m.operated12 += company.operated12;
      m.remainingNet += company.remainingNet;
      if (!m.members!.includes(company.name)) m.members!.push(company.name);
      for (const row of company.yearly) m.years.set(row.y, (m.years.get(row.y) ?? 0) + row.oe);
      for (const f of company.fields) {
        const prev = m.byField.get(f.id);
        m.byField.set(f.id, prev ? { ...prev, share: Math.min(100, prev.share + f.share), operator: prev.operator || f.operator } : { ...f });
      }
    }
  }
  const companies: Company[] = [...merged.values()].map(({ byField, years, cutoffs, ...c }) => {
    const fields = [...byField.values()].sort((a, b) => b.oe12 * b.share - a.oe12 * a.share);
    return {
      ...c,
      fields,
      operatedFields: fields.filter((f) => f.operator).length,
      yearly: [...years.entries()].sort((a, b) => a[0] - b[0]).map(([y, oe]) => ({ y, oe })),
      yearlyThrough: completeThrough(cutoffs),
    };
  });
  return {
    cutoff: [...new Set(files.map((file) => file.cutoff))].join(' / '),
    note: [...new Set(files.map((file) => file.note))].join(' '),
    companies: companies.sort((a, b) => b.equity12 - a.equity12),
  };
}

/** The box around most of `boxes` – the outer 3 % on each side left out, so a far-off outlier doesn't count. */
/** Region id → the short name of its source (Sodir, NSTA …), for the place's data line. */
const REGION_SOURCES: Record<string, string> = Object.fromEntries(ALL_REGION_IDS.map((id) => [id, regionById(id).sourceShort ?? id]));

function coreBox(boxes: [number, number, number, number][]): [number, number, number, number] | null {
  if (!boxes.length) return null;
  const q = (i: number, p: number) => {
    const v = boxes.map((b) => b[i]).sort((a, b) => a - b);
    return v[Math.min(v.length - 1, Math.max(0, Math.round(p * (v.length - 1))))];
  };
  return [q(0, 0.03), q(1, 0.03), q(2, 0.97), q(3, 0.97)];
}

/** ISO3 → the ISO2 the infrastructure data uses, where the country names differ between the two sources */
const ISO3_EXCEPTIONS: Record<string, string> = { GBR: 'UK', CIV: 'CI', COG: 'CG', MMR: 'MM', TUR: 'TR', BIH: 'BA', TTO: 'TT' };

/** "1.4 Mboe/d" / "85 kboe/d" */
function fmtKboed(v: number): string {
  return v >= 1000 ? `${fmt(v / 1000, 1)} Mboe/d` : `${fmt(v, 0)} kboe/d`;
}

/** Bounding box of a circle of `km` around a point. */
function circleBbox(lon: number, lat: number, km: number): [number, number, number, number] {
  const dLat = km / 110.574;
  const dLon = km / (111.32 * Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
  return [lon - dLon, lat - dLat, lon + dLon, lat + dLat];
}

/** Loads a file of every region and keeps asking for those that did not come; `use` gets what there is so far. Returns the stop function. */
function keepLoadingRegions<T>(load: (region: string) => Promise<T>, use: (files: Record<string, T>) => void): () => void {
  let active = true;
  const stop = keepTrying(async () => {
    const { loaded, error } = await loadMap(ALL_REGION_IDS, load);
    if (active) use(loaded);
    if (error) throw error;
  });
  return () => { active = false; stop(); };
}
