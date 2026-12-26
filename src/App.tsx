import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import MapView from './map/MapView';
import { hasPosition } from './map/markerCore.ts';
import type { Marked } from './map/selectionMarker';
import { clusteredView, darkMap } from './map/layers';
import { isOn, resolveLayers, setToggle } from '../shared/lensCore.ts';
import LayerControl from './components/LayerControl';
import PlaceBar from './components/PlaceBar';
import PlaceSummary from './components/PlaceSummary';
import Overview from './components/Overview';
import FeatureDetail from './components/FeatureDetail';
import Countries from './components/Countries';
import Insights from './components/Insights';
import Prices, { PriceRow } from './components/Prices';
import History from './components/History';
import TimelineBar from './components/TimelineBar';
import Search, { type SearchPick } from './components/Search';
import SettingsMenu from './components/SettingsMenu';
import AboutData from './components/AboutData';
import LensChips from './components/LensChips';
import { HintLayer } from './components/Hint';
import MapLegend from './components/MapLegend';
import MoreMenu from './components/MoreMenu';
import Emissions from './components/Emissions';
import Browse, { queryTitle } from './components/Browse';
import { queryFromParams, rowsOf, type BrowseQuery, type BrowseRow } from '../shared/browseCore.ts';
import { usePageSwipe } from './lib/pageSwipe';
import SwipeLabel from './components/SwipeLabel';
import { paramsFromState, type NavState } from './lib/navCore.ts';
import TradeCrumbs from './components/TradeCrumbs';
import { areaCountries, companiesInPlace, countryRatios, dataBasis, deviatingCountries, deviationText, isWorldView, metricsFor, oeText, officialProduction, placeLabel, placeRows, viewPlace, viewTotals, type Place } from '../shared/placeCore.ts';
import { PANEL_W, RAIL_W, clampPanelWidth, isNarrowMap, isWidePanel } from './lib/panelCore.ts';
import { safeAreas } from './lib/safeArea.ts';
import FullButton from './components/FullButton';
import PanelResizer from './components/PanelResizer';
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
import Tour from './components/Tour';
import Guide from './components/Guide';
import { GUIDE_STEPS } from './lib/guideCore.ts';
import Shortcuts from './components/Shortcuts';
import PlaceReport, { type ReportTab } from './components/PlaceReport';
import type { InsightLink } from './lib/insightsCore.ts';
import { companyCountries, iso2Of, iso3Of, parseReportKey } from './lib/reportCore.ts';
import { savedEntry } from './lib/mineCore.ts';
import StatusLine from './components/StatusLine';
import { shortcutAction } from './lib/shortcutsCore.ts';
import MapMenu, { type MenuPoint } from './components/MapMenu';
import { formatLatLon, placeId } from './lib/mapMenuCore.ts';
import { largestBasins } from './lib/tourCore.ts';
import { type NearbyItem } from './lib/nearby';
import { CompanyDetail, CompanyList } from './components/Companies';
import { regionById } from './config/regions';
import { HISTORY_EVENTS_BY_ID } from './config/historyEvents';
import { useIsMobile } from './lib/useMobile';
import { useSheet } from './lib/sheet';
import SheetHead from './components/SheetHead';
import { featureText } from './map/featureText';
import { countryName, type CountryOption } from './lib/countryNames';
import { tilesUrl } from './lib/tiles';
import { searchEntry, type SearchEntry } from './lib/search';
import { currentCompany, groupOf } from '../shared/companyGroups.ts';
import { msm3ToKboed } from './lib/format';
import type { MapFocus } from './map/focus';
import { loadCountryOutlines, loadTrade } from './lib/data';
import { drawnScope, isTradeRegion, letGo, scopeKey, tradeRegion, type TradeRegionId, type TradeScope } from './lib/tradeCore.ts';
import type { BaseProps, LayerState, Lens, Toggle, ViewStats, WorldFuel, WorldLayers } from './types';
import { bbox, coreBox, PHONE_WORLD, phonePortrait, ALL_REGION_IDS, REGION_SOURCES, regionOfId, startBounds, tradeFly, tradeWorldFly, worldFly, type FlyTo } from './app/boxes';
import { layerToShow, loadLayerPrefs, saveLayerPrefs, startLens, toggleOf } from './app/layerPrefs';
import { mergeCompanies } from './app/mergeCompanies';
import ProximityToast from './app/ProximityToast';
import { Rail, TabBar } from './app/Rail';
import { LENS_TITLES, TAB_LABELS, type Tab } from './app/tabs';
import { useLookups } from './app/useLookups';
import { useBrowseFile, useCompanyFiles, useMapData } from './app/useMapData';
import { useNearMe } from './app/useNearMe';
import { useLivePrices, usePrices } from './app/usePrices';
import { useGuide } from './app/useGuide';
import { useCountryEmissions } from './app/useCountryEmissions';
import { usePlaceReport } from './app/usePlaceReport';
import { SITE_SOURCE } from '../shared/siteEmissionsCore.ts';
import { reportsEmissions } from './lib/countryEmissions.ts';
import { useSearchIndex } from './app/useSearchIndex';
import { useInsights } from './app/useInsights';
import { useTimeline } from './app/useTimeline';
import { useTour } from './app/useTour';
import { useUrlState } from './app/useUrlState';
import { storageTitle, storageWhat } from '../shared/storageCore.ts';

/** the link names a position on the map (read before the map writes its own) */
const START_HASH = /map=/.test(location.hash);
/** Panel shown over the current tab – on phones – the map layers. */
type Overlay = 'layers';
/** what pick() is told about a feature it has not loaded yet: a search entry, its box when known */
type PickEntry = Omit<SearchEntry, 'bbox'> & { bbox?: SearchEntry['bbox'] };
/** room the Tour's caption takes at the bottom of a phone's screen (px) */
const TOUR_CAPTION_H = 200;
/** ISO3 → the ISO2 the infrastructure data uses, where the country names differ between the two sources */
const ISO3_EXCEPTIONS: Record<string, string> = { GBR: 'UK', CIV: 'CI', COG: 'CG', MMR: 'MM', TUR: 'TR', BIH: 'BA', TTO: 'TT' };
/** What a saved feature is, in Mine */
const KIND_NAMES: Record<string, string> = { field: 'Field', discovery: 'Discovery', facility: 'Facility', pipeline: 'Pipeline', wellbore: 'Wellbore', licence: 'Licence', flare: 'Gas flaring site', emission: 'Emission site', storage: 'CO₂ storage' };
/** the window's width without the safe areas at its sides (an iPhone Duo's or a turned phone's camera) */
const windowSize = () => {
  const safe = safeAreas();
  return { winW: window.innerWidth - safe.left - safe.right, safeLeft: safe.left };
};

export default function App() {
  const params = new URLSearchParams(location.search);
  const [initialBounds] = useState(() => startBounds(params));
  const [layers, setLayers] = useState<LayerState>(() => loadLayerPrefs(startLens(params)));
  /** what the map draws: the lens's layers with the user's changes */
  const mapLayers = useMemo(() => resolveLayers(layers), [layers]);
  const lens = layers.lens;
  /** Turn one switch on or off (kept as a change to the lens default). */
  const setLayerOn = useCallback((t: Toggle, on: boolean) => setLayers((l) => (isOn(l.lens, l.extra, t) === on ? l : { ...l, extra: setToggle(l.lens, l.extra, t, on) })), []);
  const { dataVersion, refresh, extraSources, summaries, tileIndex, tileProblem, basins, countryData, countryDataError } = useMapData();
  const deepLink = !!(params.get('id') || params.get('company') || params.get('country') || params.get('trade') || params.get('year') || params.get('tab') || params.get('lens') || params.get('browse') || params.get('where') || params.get('stats'));
  const [tab, setTab] = useState<Tab>(params.get('company') || params.get('tab') === 'companies' ? 'companies' : params.get('tab') === 'nearby' || params.get('tab') === 'more' || params.get('tab') === 'mine' || params.get('tab') === 'insights' ? (params.get('tab') as Tab) : 'explore');
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  /** the app menu (theme, feedback, about the data) – ?tab=settings is the old link to the Settings panel */
  const [menuOpen, setMenuOpen] = useState(params.get('tab') === 'settings');
  /** "About the data" – ?tab=data, also the old link to the Data tab */
  const [aboutOpen, setAboutOpen] = useState(params.get('tab') === 'data');
  /** phones: the place whose note on the figures is open (the ⓘ of the place bar) */
  const [figuresFor, setFiguresFor] = useState<string | null>(null);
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
  /** the region open in Energy & trade; a country opened from it goes back to it */
  const [tradeRegionId, setTradeRegionId] = useState<TradeRegionId | null>(() => { const id = params.get('trade'); return isTradeRegion(id) ? id : null; });
  /** the Prices page of Energy & trade, in place of its world page */
  const [pricesOpen, setPricesOpen] = useState(() => startLens(params) === 'energy' && params.get('prices') === '1' && !countryCode && !tradeRegionId);
  useEffect(() => { if (lens !== 'energy') setPricesOpen(false); }, [lens]);
  /** the report open over the map – ?report=NO (a country) or ?report=b:<basin id> */
  const [report, setReport] = useState<string | null>(() => (parseReportKey(params.get('report')) ? params.get('report') : null));
  const reportKey = parseReportKey(report);
  /** the tab the report opens on */
  const [reportTab, setReportTab] = useState<ReportTab>('overview');
  /** fields saved in this visit before the field numbers were in: they get their figure once it is (fillSnaps) */
  const snapsWaiting = useRef(new Set<string>());
  const [snapWanted, setSnapWanted] = useState(false);
  /** the country Insights is about (ISO3); null: the world */
  const [insightsOf, setInsightsOf] = useState<string | null>(() => (tab === 'insights' && /^[A-Z]{3}$/.test(params.get('of') ?? '') ? params.get('of') : null));
  /** country in focus on the map – the place, when it is a country: its infrastructure in colour, the rest dimmed */
  const focusCountry = place.where.startsWith('c:') ? place.where.slice(2) : null;
  const [selectedId, setSelectedId] = useState<string | null>(() => params.get('id'));
  const [flyTo, setFlyTo] = useState<FlyTo | null>(null);
  const historyOn = lens === 'history';
  const { historyData, historyError, reloadHistory, hist, setHist, patchHist, activeEvent, timelineFrom, timelineTo } = useTimeline({
    historyOn,
    wanted: historyOn || reportKey?.kind === 'country' || tab === 'insights',
    startYear: Number(params.get('year')),
    setFlyTo,
    onPlay: () => setSelectedId(null),
  });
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
  /** the tour is about the basins: Oil & gas with the fields on, and no company, country or selection in the way */
  const clearForTour = useCallback(() => {
    setLayersOpenDesktop(false);
    setMenuOpen(false);
    setHover(null);
    setLayers((l) => ({ ...l, lens: 'oilgas', extra: setToggle('oilgas', l.extra, 'fields', true) }));
    setHist((h) => (h.playing ? { ...h, playing: false } : h));
    setSelectedId(null);
    setCompanyId(null);
    setPlaceState({ where: 'world' });
  }, [setHist]);
  /** ?tour starts it once the basins are in */
  const { tour, touring, stops, startTour, endTour, step: stepTo, togglePlaying } = useTour({ basins, onLoad: params.has('tour'), onStart: clearForTour, setFlyTo });
  /** the map menu (right-click / long press), where it was opened */
  const [mapMenu, setMapMenu] = useState<MenuPoint | null>(null);
  const closeMapMenu = useCallback(() => setMapMenu(null), []);
  const [helpOpen, setHelpOpen] = useState(false);
  /** the Quick guide: by itself on a first visit, later from the menu */
  const { guide, openGuide, closeGuide, nextStep } = useGuide();
  // the map comes first: the panel opens when there is something to show (a link, a click, a tab)
  const [panelOpenDesktop, setPanelOpenDesktop] = useState(deepLink);
  const sheet = useSheet(mobile, deepLink && !(historyOn && !params.get('id')) ? 'half' : 'peek');
  const sheetSnap = useRef(sheet.snap);
  sheetSnap.current = sheet.snap;
  const { ensure: ensureSheet, limit: limitSheet, show: showSheet, restore: restoreSheet, setSnap: setSheet } = sheet;
  /** Desktop: open the side panel. Phone: make sure at least half of the bottom sheet is showing. */
  const setPanelOpen = useCallback((open: boolean) => {
    setPanelOpenDesktop(open);
    if (open) ensureSheet('half');
  }, [ensureSheet]);
  /** the object, country or region that is open, for the sheet (set further down, where all it needs is) */
  const openThing = useRef<string | null>(null);
  /**
   * The panel for something opened – on phones the sheet goes back to the height before once it is closed. Tapped on the
   * map while the sheet is down over something else that is open, it stays down: that is how the user wants to look around.
   */
  const showPanelFor = useCallback((thing: string, fromMap = false) => {
    setPanelOpenDesktop(true);
    if (fromMap && sheetSnap.current === 'peek' && openThing.current && openThing.current !== thing) return;
    showSheet(!openThing.current);
  }, [showSheet]);
  const panelOpen = mobile || panelOpenDesktop;
  /** the panel's width on desktop, dragged by its edge (PanelResizer) */
  const prices = usePrices(historyOn);
  const livePrices = useLivePrices((lens === 'energy' && tab === 'explore') || tab === 'insights');
  /** History was opened to read the prices: it starts at them */
  const pricesWanted = useRef(false);
  const [panelWanted, setPanelWanted] = useState(() => {
    try { return Number(localStorage.getItem('ogm.panelW')) || PANEL_W; } catch { return PANEL_W; }
  });
  const [{ winW, safeLeft }, setWin] = useState(windowSize);
  useEffect(() => {
    const onResize = () => setWin(windowSize());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const panelW = clampPanelWidth(panelWanted, winW);
  const setPanelW = useCallback((w: number) => {
    setPanelWanted(w);
    try { localStorage.setItem('ogm.panelW', String(w)); } catch { /* ignore */ }
  }, []);
  const leftInset = mobile || touring ? 0 : safeLeft + RAIL_W + (panelOpen ? panelW + 12 : 0);
  /** little map beside the panel (an iPad held upright, an open iPhone Duo): what lies on it is laid out as on a phone */
  const mapNarrow = !mobile && !touring && isNarrowMap(safeLeft + winW - leftInset);
  /** the panel as a full page over the map (?full=1) – what is about one thing, a list or the companies */
  const [fullWanted, setFull] = useState(params.get('full') === '1');
  const canFull = !mobile && panelOpenDesktop && !touring && (!!selectedId || tab === 'companies' || tab === 'insights' || (tab === 'explore' && lens !== 'history'));
  const full = fullWanted && canFull;
  useEffect(() => { if (fullWanted && !canFull) setFull(false); }, [fullWanted, canFull]);
  const wide = !mobile && (full || isWidePanel(panelW));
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

  const { index, indexVersion, pendingFly, clicked, ensureLookups } = useLookups({ tileIndex, selectedId, viewRef, setFlyTo });

  // --- global search index --------------------------------------------------------------------------
  const { entries: searchEntries, entriesRef: searchEntriesRef, loadingMore: searchMoreLoading, want: wantSearch } = useSearchIndex(tileIndex);
  const wells = useMemo(
    () => (mapLayers.visible.wellbores ? [...index.current.values()].map((f) => f.properties as BaseProps).filter((p) => p.kind === 'wellbore') : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [indexVersion, mapLayers.visible.wellbores],
  );

  /** the map shows only some countries (Layers → Filters) */
  const filtered = layers.countries.length > 0;
  /** the whole world is in view, nothing filtered or in focus: its official production, the same figures as the panel's */
  const worldInView = !!view && !filtered && !companyId && !focusCountry && isWorldView(view.bounds);
  const worldOfficial = useMemo(() => (countryData?.world ? officialProduction(countryData.world, countryData.world) : null), [countryData]);
  const viewOfficial = worldInView ? worldOfficial : null;
  // the summary needs it for any place; Companies for a place that is not the world (equity of the fields in it)
  // the status line counts the panel's own rows: what the tiles hold depends on the zoom, and never adds up to quite the same
  const statusWantsRows = !!view && !historyOn && !touring && !(worldInView && (viewOfficial || !countryData && !countryDataError));
  const browseWanted = statusWantsRows || full || !!browseList || !!report || snapWanted || (tab === 'mine' && minesHas('feature')) || (tab === 'explore' && lens === 'oilgas' && panelOpen && (!mobile || sheet.snap !== 'peek')) || (tab === 'companies' && place.where !== 'world') || (tab === 'insights' && !!insightsOf);
  const browseFile = useBrowseFile(tileIndex, browseWanted);

  // company files (equity per field) are only needed for the Companies tab
  const companiesWanted = tab === 'companies' || tab === 'insights' || !!companyId || browseList?.what === 'companies' || (tab === 'mine' && minesHas('company'));
  const companyFiles = useCompanyFiles(companiesWanted, dataVersion);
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
  const placeData = placeFields ? dataBasis(placeRegions, REGION_SOURCES) : null;
  const placeBasis = placeData?.text ?? (place.where === 'world' ? 'Reported where available, estimates elsewhere' : '');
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
  /** the companies with their numbers in the place (the world: their totals) */
  const companiesRanked = useMemo(() => {
    if (!allCompanies) return null;
    if (place.where === 'world') return companiesInPlace(allCompanies.companies, null);
    if (browseFile === 'missing') return [];
    return placeFields ? companiesInPlace(allCompanies.companies, placeFields) : null;
  }, [allCompanies, place.where, placeFields, browseFile]);

  const onDataRefreshed = useCallback((sources: string[]) => {
    refresh();
    if (sources.includes('history')) reloadHistory();
  }, [refresh, reloadHistory]);

  useEffect(() => saveLayerPrefs(layers), [layers]);

  const navState: NavState = {
    tab, lens, where: place.where, browse, id: selectedId, company: companyId, about: aboutOpen,
    focus: null, country: countryCode, trade: tradeRegionId, year: lens === 'history' ? hist.year : null, stats: overviewRegion, report, full, prices: pricesOpen, of: insightsOf,
  };
  const { goBack, goBackTo, replaceNext, lastPickFromMap, forward, behind, namePage } = useUrlState(navState, (s) => {
    setTab(s.tab);
    setLayers((l) => (l.lens === s.lens ? l : { ...l, lens: s.lens as Lens }));
    setPlaceState((p) => (p.where === s.where ? p : s.where === 'view' && viewRef.current ? viewPlace(viewRef.current.bounds, filteredRef.current) : { where: s.where }));
    setBrowse(s.browse);
    setSelectedId(s.id);
    setCompanyId(s.company);
    setAboutOpen(s.about);
    setCountryCode(s.country);
    setTradeRegionId(isTradeRegion(s.trade) ? s.trade : null);
    setPricesOpen(!!s.prices);
    setOverviewRegion(s.stats ?? null);
    setReport(s.report ?? null);
    setInsightsOf(s.of ?? null);
    setFull(!!s.full);
    if (s.year != null) setHist((h) => ({ ...h, year: s.year as number, playing: false }));
    if (s.id || s.company || s.browse || s.stats || s.tab !== 'explore') setPanelOpenDesktop(true);
  });

  // a link with a legal entity (?company=equinor-energy-as) or a company that is part of another one now: go to its group
  useEffect(() => {
    if (!companyId || !companyFiles || !allCompanies || allCompanies.companies.some((c) => c.id === companyId)) return;
    const entity = Object.values(companyFiles).flatMap((f) => f.companies).find((c) => c.id === companyId);
    const id = entity ? groupOf(entity.name).id : currentCompany(companyId).id;
    if (!allCompanies.companies.some((c) => c.id === id)) return;
    // the same page under its group's name: in place of the history entry
    replaceNext.current = true;
    setCompanyId(id);
  }, [companyId, companyFiles, allCompanies, replaceNext]);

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
  /** Jump the timeline to an event, show its story and fly there. */
  const pickEvent = useCallback((id: string) => {
    const e = HISTORY_EVENTS_BY_ID.get(id);
    if (!e) return;
    setHist((h) => ({ ...h, year: e.year, eventId: e.id, playing: false, opening: false }));
    setSelectedId(null);
    setOverlay(null);
    setPanelOpen(true);
    limitSheet('half');
    setFlyTo({ bbox: [e.lon, e.lat, e.lon, e.lat], key: Date.now(), zoom: e.zoom ?? 4.5 });
  }, [setPanelOpen, limitSheet, setHist]);
  // --- Tour ----------------------------------------------------------------------------------------
  /** the empty search box: fly to one of the largest basins */
  const jumps = useMemo(() => (basins ? largestBasins(basins.basins, 8) : []), [basins]);
  const openTab = (next: Tab) => {
    // Explore is about today: it leaves the timeline, which has a button of its own
    if (next === 'explore' && historyOn) setLens('oilgas');
    setTab(next);
    setOverlay(null);
    setSelectedId(null);
    setPanelOpen(true);
  };
  /** Phones, a tab: opens it, or closes the panel when it already shows it – like the rail on a computer. */
  const tapTab = (next: Tab) => {
    if (sheet.snap !== 'peek' && !historyShown && !selectedId && tabShown(next)) setSheet('peek');
    else openTab(next);
  };
  /** back to the world in Countries & trade (set further down, where all it needs is) */
  const letTradeGo = useRef<() => void>(() => undefined);
  /**
   * A lens chip, or History in the rail: the map's layers and the Explore panel switch together. A company or country in focus stays –
   * the timeline shows the past instead. Energy & trade and History are about countries: they start from the world.
   * A selected object stays open and marked on the map too; the chip that is on already closes it, back to the lens's own panel.
   */
  const setLens = useCallback((next: Lens) => {
    setLayers((l) => (l.lens === next ? l : { ...l, lens: next }));
    setTab('explore');
    setOverlay(null);
    if (next === lens || next === 'history') setSelectedId(null);
    setPanelOpenDesktop(true);
    if (next === 'history') {
      setCompanyId(null);
      setPlaceState({ where: 'world' });
    } else setHist((h) => (h.playing ? { ...h, playing: false } : h));
    // Countries & trade again: from a country or region back to the world
    if (next === 'energy' && next === lens && (countryCode || tradeRegionId || pricesOpen)) letTradeGo.current();
    if (next !== lens && ((next === 'history' && historyData) || next === 'energy')) setFlyTo(next === 'energy' ? tradeWorldFly() : worldFly());
  }, [lens, historyData, setHist, countryCode, tradeRegionId, pricesOpen]);
  /** History shows in the Explore panel but has its own button in the rail; on phones it is under More. */
  const historyShown = historyOn && tab === 'explore';
  const tabShown = (t: Tab) => (historyShown ? mobile && t === 'more' : tab === t || (t === 'mine' && tab === 'nearby') || (mobile && t === 'more' && tab === 'insights'));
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
    if (p) showPanelFor(p.id, true);
  }, [showPanelFor, clicked, lastPickFromMap]);

  /** Infrastructure opened while its switch is off: to the lens it belongs to, rather than one more change on top of a lens about something else. */
  const showLayerOf = useCallback((kind: string, well = false) => {
    const t = well ? 'wells' : toggleOf(kind as SearchEntry['kind']);
    const home: Lens = t === 'flaring' || t === 'emissions' || t === 'storage' ? 'emissions' : 'oilgas';
    if (t !== 'ships') setLayers((l) => (isOn(l.lens, l.extra, t) ? l : { ...l, lens: home }));
  }, []);
  /** Open a feature and fly to it – at once when its bbox is known, else as soon as its region's lookup is in. */
  const pick = useCallback((id: string, entry?: PickEntry) => {
    const f = index.current.get(id);
    if (!f && entry) clicked.current = { id, name: entry.name, kind: entry.kind as BaseProps['kind'], region: entry.region, country: entry.country };
    setSelectedId(id);
    showPanelFor(id);
    // a list knows only a pipeline's midpoint: wait for its lookup, and show the whole of it
    const box = f ? bbox(f.geometry) : entry?.kind === 'pipeline' && entry.bbox && entry.bbox[0] === entry.bbox[2] ? undefined : entry?.bbox;
    // a point (a field's bubble, a platform): close enough to see it among its neighbours
    if (box) setFlyTo({ bbox: box, key: Date.now(), zoom: box[0] === box[2] && box[1] === box[3] ? (f ? 11 : 8) : undefined });
    else pendingFly.current = id;
  }, [showPanelFor, clicked, index, pendingFly]);

  const rankById = new Map((allCompanies?.companies ?? []).map((c, i) => [c.id, i] as const));
  const company = companyId ? allCompanies?.companies.find((c) => c.id === companyId) ?? null : null;
  const companyShares = useMemo(() => (company ? Object.fromEntries(company.fields.map((f) => [f.id, f.share ?? 0])) : null), [company]);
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
  const { geo, compass, alertKm, setAlertKm, nearPromptDismissed, dismissNearPrompt, proximity, nearbyRadius, setNearbyRadius, centerOnMe, startLocating } = useNearMe({
    dataVersion,
    limitSheet,
    setFlyTo,
    // near me is about infrastructure: from Energy & trade or the timeline back to Oil & gas
    onFirstFix: () => setLayers((l) => (l.lens === 'energy' || l.lens === 'history' ? { ...l, lens: 'oilgas' } : l)),
  });
  const toggleImagery = useCallback(() => setLayers((l) => ({ ...l, imagery: l.imagery === 'satellite' ? 'map' : 'satellite' })), []);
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
  const pickNearby = useCallback(
    (item: NearbyItem) => {
      const need = toggleOf(item.kind);
      setLayerOn(need, true);
      if (need === 'discoveries') setLayerOn('fields', true);
      clicked.current = { ...item.props, region: item.region }; // shown at once; the lookup with all properties follows
      pick(item.id);
    },
    [pick, setLayerOn, clicked],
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
    const what = p.kind === 'storage' ? storageWhat({ stage: p.stage }) : KIND_NAMES[p.kind]?.toLowerCase() ?? 'feature';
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
      showPanelFor(`ais-${item.id}`);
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
  const showWorld = useCallback(() => setFlyTo(tradeWorldFly()), []);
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
    (code: string | null, fly = false, showChoropleth = true, fromMap = false) => {
      setTab('explore');
      setLayers((l) => (l.lens === 'energy' ? l : { ...l, lens: 'energy' }));
      setCountryCode(code);
      setPricesOpen(false);
      setSelectedId(null);
      setCompanyId(null);
      setOverlay(null);
      setPanelOpenDesktop(true);
      // back to the world: the sheet to where it was
      if (!code) return;
      showPanelFor(code, fromMap);
      if (showChoropleth) setLayerOn('countries', true);
      if (!fly) return;
      // with trade flows on, the map frames them instead (below)
      if (!isOn('energy', layers.extra, 'flows')) flyToCountry(code);
    },
    [showPanelFor, flyToCountry, setLayerOn, layers.extra],
  );
  /** A region of the trade view, from its circle on the map or the list; null: the world. */
  const pickTradeRegion = useCallback((id: TradeRegionId | null) => {
    pickCountry(null);
    setTradeRegionId(id);
    // from its circle on the map or the list in the panel: down, the sheet can only have been tapped past
    if (id) showPanelFor(id, true);
  }, [pickCountry, showPanelFor]);
  /** Whose trade flows are drawn: the page of Energy & trade that is open. */
  const tradeScope = useMemo<TradeScope>(
    () => (lens !== 'energy' ? { kind: 'world' } : countryCode ? { kind: 'country', code: countryCode } : tradeRegionId ? { kind: 'region', id: tradeRegionId } : { kind: 'world' }),
    [lens, countryCode, tradeRegionId],
  );
  const { fuel: tradeFuel, allFlows } = mapLayers.world;
  /** the trade flow pointed at, and the one kept by a click: lit up on the map, in the diagram and in the list */
  const [flowHover, setFlowHover] = useState<string | null>(null);
  const [flowPinned, setFlowPinned] = useState<string | null>(null);
  const pinFlow = useCallback((id: string) => setFlowPinned((kept) => (kept === id ? null : id)), []);
  // it belongs to one step and fuel
  useEffect(() => {
    setFlowHover(null);
    setFlowPinned(null);
  }, [tradeScope, tradeFuel, lens]);
  // a new step of the trade view: its flows in view, whichever way it was opened – also by "back"
  const tradeStep = lens === 'energy' && mapLayers.world.flows ? scopeKey(tradeScope) : null;
  /** what is framed already: a link with a position of its own stays there */
  const framedStep = useRef(START_HASH ? tradeStep : lens === 'energy' ? 'world' : null);
  useEffect(() => {
    if (tradeStep === framedStep.current) return;
    const first = framedStep.current == null;
    framedStep.current = tradeStep;
    // (opening the view flies to the world by itself)
    if (!tradeStep || (first && tradeStep === 'world')) return;
    if (tradeStep === 'world') { setFlyTo(tradeWorldFly()); return; }
    loadTrade()
      .then((trade) => { if (framedStep.current === tradeStep) setFlyTo(tradeFly(trade, tradeFuel, tradeScope, allFlows)); })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tradeStep]);
  // another fuel can mean other lines altogether: a country the source does not list for it is drawn as its region
  const lastFuel = useRef(tradeFuel);
  useEffect(() => {
    const before = lastFuel.current;
    lastFuel.current = tradeFuel;
    if (before === tradeFuel || !tradeStep || tradeScope.kind !== 'country') return;
    loadTrade()
      .then((trade) => {
        const drawn = (fuel: WorldFuel) => scopeKey(drawnScope(trade, fuel, tradeScope));
        if (lastFuel.current === tradeFuel && framedStep.current === tradeStep && drawn(before) !== drawn(tradeFuel)) setFlyTo(tradeFly(trade, tradeFuel, tradeScope, allFlows));
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tradeFuel]);
  /** how far down each page of the trade view was when another was opened from it: back leads to the same place */
  const tradeScroll = useRef(new Map<string, number>());
  const tradePage = pricesOpen ? 'prices' : scopeKey(tradeScope);
  const leaveTradePage = () => tradeScroll.current.set(tradePage, sheet.scrollRef.current?.scrollTop ?? 0);
  useEffect(() => {
    if (lens !== 'energy' || !sheet.scrollRef.current) return;
    sheet.scrollRef.current.scrollTop = tradeScroll.current.get(tradePage) ?? 0;
    tradeScroll.current.delete(tradePage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tradeScope, pricesOpen]);
  // a link to the view on a phone: the map starts over the Atlantic, the largest flows are further east
  useEffect(() => {
    if (framedStep.current === 'world' && phonePortrait() && !START_HASH) setFlyTo({ ...tradeWorldFly(), instant: true });
  }, []);
  // --- The way back to the world (docs/superpowers/specs/2026-12-25-trade-way-back-design.md) ---
  /** the Prices page, a country or region is open */
  const placeOpen = lens === 'energy' && !!(countryCode || tradeRegionId);
  const tradeOpen = placeOpen || (lens === 'energy' && pricesOpen);
  const thing = selectedId ?? (tradeOpen ? countryCode ?? tradeRegionId ?? 'prices' : null);
  openThing.current = thing;
  // phones: the last thing open is closed – by a tap on the empty map, "←" or the browser's back
  useEffect(() => { if (!thing) restoreSheet(); }, [thing, restoreSheet]);
  /** the label on the map: once the country's name is known */
  const tradeCountryName = countryCode ? countryData?.countries.find((c) => c.code === countryCode)?.name : undefined;
  const tradeShown = placeOpen && !company && (!countryCode || !!countryData || !!countryDataError);
  /** Nothing in focus any more, the world in view; the panel stays open or closed. A page of its own: the browser's back undoes it. */
  letTradeGo.current = () => {
    setPricesOpen(false);
    setCountryCode(null);
    setTradeRegionId(null);
    setSelectedId(null);
    // a country in focus from Fields & infrastructure would have its label there next
    if (focusCountry) setPlaceState({ where: 'world' });
    // the Prices page left the map where it was
    if (placeOpen) showWorld();
  };
  /** from a country to the region it was opened from */
  const toTradeRegion = () => {
    setCountryCode(null);
    setSelectedId(null);
  };
  /** the panel's "‹", which names the page it leads to */
  const panelUp = () => goBackTo(
    { ...navState, country: null, trade: countryCode ? tradeRegionId : null, prices: false },
    () => (pricesOpen ? setPricesOpen(false) : countryCode ? pickCountry(null) : pickTradeRegion(null)),
  );
  /** The Prices page of Countries & trade, from its row or the search. The map keeps showing the trade between regions. */
  const openPrices = () => {
    if (lens !== 'energy') setLens('energy');
    else if (tab === 'explore') leaveTradePage();
    pickCountry(null);
    setTradeRegionId(null);
    setPricesOpen(true);
    showPanelFor('prices');
  };
  /** From there to the prices through history: the timeline's panel, opened at its graphs. */
  const openPriceHistory = (fuel: WorldFuel) => {
    pricesWanted.current = true;
    patchHist({ fuel });
    setLens('history');
    setPanelOpen(true);
  };
  /** a click on the empty map waits to be a double click (that zooms) or the start of a drag */
  const lettingGo = useRef(0);
  const stay = () => { window.clearTimeout(lettingGo.current); lettingGo.current = 0; };
  /** this press only closes what is open over the map, or is the second of a double click */
  const pressTaken = useRef(false);
  const onPress = useRef<() => void>(() => undefined);
  onPress.current = () => {
    pressTaken.current = !!lettingGo.current || !!mapMenu || layersOpenDesktop || !!document.activeElement?.closest('.topbar input');
    stay();
  };
  useEffect(() => {
    const h = () => onPress.current();
    window.addEventListener('pointerdown', h, true);
    return () => window.removeEventListener('pointerdown', h, true);
  }, []);
  const onUserMove = () => { stay(); closeMapMenu(); };
  const onEmptyClick = () => {
    const what = letGo({ flow: !!flowPinned, object: !!selectedId, trade: tradeOpen });
    if (what === 'flow') { setFlowPinned(null); return; }
    select(null);
    if (what === 'object' || pressTaken.current) return;
    // nothing open: phones close the panel
    if (what === 'trade' || mobile) lettingGo.current = window.setTimeout(() => { lettingGo.current = 0; if (what === 'trade') letTradeGo.current(); else limitSheet('peek'); }, 300);
  };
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
  /** emissions from oil and gas per country: for a country report, the country page and the fact box of a basin that has reported figures beside it */
  const emissions = useCountryEmissions(
    reportKey?.kind === 'country' || tab === 'insights' || (tab === 'explore' && lens === 'energy' && !!countryCode) || (selected?.kind === 'emission' && !!selected.basin && reportsEmissions(String(selected.country))),
  );
  const insights = useInsights({
    wanted: tab === 'insights', code: insightsOf, history: historyData, historyError, countries: countryData, countriesError: countryDataError, live: livePrices, emissions,
    // a share of what only some regions produce would be wrong: they are asked for until all are there
    companies: companyFiles && ALL_REGION_IDS.every((r) => companyFiles[r]) ? allCompanies : null, fields: browseFile === 'missing' ? 'missing' : allFieldRows, iso2: insightsOf ? iso2ByIso3.get(insightsOf) : undefined,
  });
  /** the country open in Energy & trade, as reports name it */
  const countryIso2 = countryCode ? iso2Of(countryCode) : undefined;
  const reportIso3 = reportKey?.kind === 'country' ? iso3Of(reportKey.id) : undefined;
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
    [setPanelOpen, limitSheet, flyToCountry, iso2ByIso3, countryOptions, pickCountry, searchEntriesRef],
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
  }, [browseFile, basins, limitSheet, searchEntriesRef]);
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
  const { reportFields, reportDiscoveries, reportBasis, reportOfficial, reportHistory } = usePlaceReport({ reportKey, allFieldRows, browseFile, countryData, historyData, historyError, iso2ByIso3 });
  /** Open the report of a country (ISO2) or a basin (b:<id>). */
  const openReport = useCallback((key: string, on: ReportTab = 'overview') => {
    setMapMenu(null);
    setReportTab(on);
    setReport(key);
  }, []);
  const closeReport = useCallback(() => goBack(() => setReport(null)), [goBack]);
  const openInsights = (code: string | null) => {
    setInsightsOf(code);
    openTab('insights');
    sheet.scrollRef.current?.scrollTo({ top: 0 });
  };
  /** From a takeaway to the page with its figures. */
  const openInsightLink = (to: InsightLink) => {
    if (to.to === 'report') {
      const iso2 = iso2Of(to.country);
      if (iso2) openReport(iso2, to.tab);
    } else if (to.to === 'history') {
      patchHist({ year: to.year, fuel: to.fuel, eventId: null, playing: false, opening: false });
      setLens('history');
      setPanelOpen(true);
    } else if (to.to === 'trade') {
      setTradeRegionId(null);
      setWorld({ fuel: to.fuel });
      pickCountry(to.country ?? null, true);
    } else if (to.to === 'prices') openPrices();
    else {
      const iso2 = insightsOf ? iso2ByIso3.get(insightsOf) : undefined;
      setPlace(to.to === 'companies' && iso2 ? `c:${iso2}` : 'world');
      setCompanyId(null);
      setBrowse(null);
      if (to.to === 'explore' && lens !== 'oilgas') setLens('oilgas');
      openTab(to.to);
    }
    sheet.scrollRef.current?.scrollTo({ top: 0 });
  };
  /** …and to the event that is its background, or came after it. */
  const openInsightEvent = (id: string) => {
    setLens('history');
    pickEvent(id);
  };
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
    const need = layerToShow(selected, { storage: isOn(layers.lens, layers.extra, 'storage') });
    setLayerOn(need, true);
    if (need === 'discoveries') setLayerOn('fields', true);
    if (selected.kind === 'facility' && selected.active === false && !layers.showInactive) setLayers((l) => ({ ...l, showInactive: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id]);

  /** what the map keeps a marker on, however far it is zoomed out */
  const markedBox = selectedId ? index.current.get(selectedId)?.geometry : undefined;
  const markedKind = selected?.kind;
  const markedName = !selected ? '' : selected.kind === 'storage' ? storageTitle(selected) : niceName(selected.name);
  const marked = useMemo<Marked | null>(
    () => (selectedId && markedKind ? { id: selectedId, kind: markedKind, name: markedName, box: markedBox ? bbox(markedBox) : null } : null),
    [selectedId, markedKind, markedName, markedBox],
  );
  /** Back to the selected object: from its marker on the map, or "Show on map" in its fact box. */
  const showSelected = () => {
    if (!marked) return;
    const ship = vesselMmsi != null ? ais.data?.vessels.find((v) => v.m === vesselMmsi) : undefined;
    if (full) closeFull();
    if (ship) {
      const [lon, lat] = estimatePosition(ship, Date.now() / 1000);
      limitSheet('half');
      setFlyTo({ bbox: [lon, lat, lon, lat], key: Date.now(), zoom: 9 });
    } else pick(marked.id);
  };

  // a refinery's former id in a saved or shared link: on to the site that took its place
  const movedTo = selected?.movedTo;
  useEffect(() => {
    if (typeof movedTo !== 'string') return;
    replaceNext.current = true;
    setSelectedId(movedTo);
  }, [movedTo, replaceNext]);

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
  // An iPhone Duo opened or closed, an iPad turned: the other layout goes on with what was open in this one
  const layoutWas = useRef(mobile);
  useEffect(() => {
    if (layoutWas.current === mobile) return;
    layoutWas.current = mobile;
    if (mobile) {
      if (layersOpenDesktop) setOverlay('layers');
      setLayersOpenDesktop(false);
      if (!panelOpenDesktop && !menuOpen) setSheet('peek');
      else if (sheetSnap.current === 'peek') setSheet('half');
      return;
    }
    if (overlay === 'layers') setLayersOpenDesktop(true);
    setOverlay(null);
    // More is a tab on phones only: here it is the menu of the gear
    const more = tab === 'more' && !selectedId;
    if (more) {
      replaceNext.current = true;
      setTab('explore');
      setMenuOpen(sheetSnap.current !== 'peek');
    }
    setPanelOpenDesktop(!more && (sheetSnap.current !== 'peek' || !!selectedId));
  }, [mobile, overlay, tab, selectedId, layersOpenDesktop, panelOpenDesktop, menuOpen, setSheet, replaceNext]);
  const overview = !!basins?.basins.length && !historyOn && mapLayers.mode !== 'world' && mapLayers.visible.bubbles && clusteredView(mapLayers, !!focus);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  /** the guide waits while something covers the map */
  const guideShown = !!guide && !tileProblem && !touring && !historyOn && !report && !full && !(mobile && (sheet.snap !== 'peek' || overlay));
  /** From the menu: the map it is about, with nothing over it. */
  const startGuide = () => {
    if (report) setReport(null);
    if (full) closeFull();
    if (lens !== 'oilgas') setLens('oilgas');
    if (mobile) setSheet('peek');
    openGuide();
  };
  const closeAbout = useCallback(() => goBack(() => setAboutOpen(false)), [goBack]);
  /** What the panel's "←" goes back to (what a right swipe does on the phone); null on a page without one. */
  const panelParent: (() => void) | null = selected ? () => setSelectedId(null)
    : tab === 'companies' && company ? () => setCompanyId(null)
    : tab === 'explore' && lens === 'oilgas' && overviewRegion ? () => setOverviewRegion(null)
    : tab === 'explore' && lens === 'oilgas' && browse ? () => setBrowse(null)
    : tab === 'insights' && insightsOf ? () => setInsightsOf(null)
    : tab === 'insights' && mobile ? () => setTab('more')
    : null;
  const tradeUp = tab === 'explore' && !selected && tradeOpen ? () => panelUp() : null;
  /** phones: what the lowered sheet says about the open object */
  const vesselOpen = vesselMmsi != null ? ais.data?.vessels.find((v) => v.m === vesselMmsi) : undefined;
  const lowered = !mobile || !selected ? null
    : selected.kind === 'vessel' ? { name: vesselOpen?.n ?? niceName(selected.name), sub: vesselOpen ? VESSEL_LABELS[vesselOpen.c].replace(/s$/, '') : 'Ship' }
    : selected.kind === 'field' && Number(selected.oe12) > 0 ? { name: niceName(selected.name), sub: oeText(msm3ToKboed(Number(selected.oe12), 365)) }
    : { ...featureText(selected), name: markedName };
  /** the list, lens or tab an object is opened from */
  const listName = tab === 'explore' && lens === 'oilgas' && browseList ? queryTitle(browseList, basins) : tab === 'explore' ? LENS_TITLES[lens] : TAB_LABELS[tab];
  const openCompany = tab === 'companies' && company ? company.short : null;
  const tradeName = tradeUp ? (pricesOpen ? 'Prices' : countryCode ? tradeCountryName ?? countryCode : tradeRegionId ? tradeRegion(tradeRegionId).name : null) : null;
  const pageName = report ? 'Report' : aboutOpen ? 'About the data' : selected ? lowered?.name ?? niceName(selected.name) : openCompany ?? tradeName ?? (tab === 'explore' && lens === 'oilgas' && overviewRegion ? 'Official statistics' : listName);
  useEffect(() => namePage(pageName));
  /** the page before this one; from a full page that is the same one beside the map */
  const behindName = full && behind === pageName ? 'Map' : behind;
  /** what "←" on an object leads to: the page before it, else where it would have been opened from */
  const openedFromName = behindName ?? listName;
  // A swipe to the right on the panel is "←", one to the left goes forward to the page just gone back from
  usePageSwipe(sheet.scrollRef, {
    enabled: mobile ? sheet.snap !== 'peek' && !overlay : panelOpen,
    onBack: tradeUp ?? (panelParent ? () => goBack(panelParent) : null),
    onForward: forward ? forward.go : null,
  });
  const backName = tradeUp ? (countryCode && tradeRegionId ? tradeRegion(tradeRegionId).name : 'World') : behindName ?? (selected ? listName : openCompany ? 'Companies' : tab === 'insights' ? (insightsOf ? 'Insights' : 'More') : 'Explore');
  /** Explore's start page on a phone: the ⓘ of the place bar opens the note on the figures there, elsewhere About data */
  const figuresNote = mobile && tab === 'explore' && lens === 'oilgas' && !overviewRegion && !browseList;
  const figuresOpen = figuresNote && figuresFor === place.where;
  const placeBar = (
    <PlaceBar
      place={place}
      label={placeName}
      basis={placeBasis}
      countries={countryOptions}
      basins={basins}
      onPlace={setPlace}
      onShow={place.where === 'world' || place.where === 'view' ? undefined : () => { if (full) closeFull(); showPlace(place.where); }}
      onAbout={() => {
        if (!figuresNote) return setAboutOpen(true);
        setFiguresFor(figuresOpen ? null : place.where);
        // the note is at the top, the bar follows the list down
        if (!figuresOpen) sheet.scrollRef.current?.scrollTo({ top: 0 });
      }}
      figuresOpen={figuresNote ? figuresOpen : undefined}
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
  const onEscape = useRef<(e: KeyboardEvent) => void>(() => undefined);
  onEscape.current = (e) => {
    if (flowPinned) { setFlowPinned(null); return; }
    if (report || aboutOpen || helpOpen || menuOpen || document.querySelector('.lightbox')) return;
    if (full) { toggleFull(); return; }
    // it closes these, or belongs to the field typed in
    if (touring || mapMenu || layersOpenDesktop || (e.target as HTMLElement | null)?.closest?.('input, select, textarea')) return;
    if (guideShown) { closeGuide(); return; }
    if (lens !== 'energy') return;
    const what = letGo({ flow: false, object: !!selected, trade: tradeOpen });
    if (what === 'object') setSelectedId(null);
    else if (what === 'trade') (countryCode && tradeRegionId ? toTradeRegion() : letTradeGo.current());
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onEscape.current(e); };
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
      data-guide={guideShown ? GUIDE_STEPS[guide.step].id : undefined}
      className={`app theme-${layers.basemap}${touring ? ' touring' : ''}${historyOn ? ' has-timeline' : ''}${mobile ? ` is-mobile sheet-${sheet.snap}` : ''}${!mobile && panelOpen ? ' panel-open' : ''}${full ? ' panel-full' : ''}${wide ? ' panel-wide' : ''}${mapNarrow ? ' map-narrow' : ''}${!mobile && layersOpenDesktop ? ' layers-open' : ''}`}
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
        marked={marked}
        onShowMarked={showSelected}
        onSelect={select}
        onPickCountry={(code) => pickCountry(code, false, true, true)}
        onPickTradeRegion={pickTradeRegion}
        tradeScope={tradeScope}
        flowHover={flowHover}
        flowPinned={flowPinned}
        onFlowHover={setFlowHover}
        onFlowPin={pinFlow}
        onEmptyClick={onEmptyClick}
        selectedCountry={lens === 'energy' ? countryCode : null}
        flyTo={flyTo}
        onHover={setHover}
        companyShares={companyShares}
        focus={focus}
        history={historyOn && historyData ? { data: historyData, year: hist.year, to: timelineTo, fuel: hist.fuel, eventId: activeEvent?.id ?? null } : null}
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
        onUserMove={onUserMove}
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
        <Rail
          tabShown={tabShown}
          panelOpen={panelOpen}
          detailOpen={!!selected}
          historyShown={historyShown}
          settingsOpen={menuOpen}
          tourReady={stops.length >= 2}
          onTab={railTab}
          onTour={startTour}
          onHistory={openHistory}
          onSettings={toggleSettings}
        />
      )}

      <div className="topbar">
        <Search
          entries={searchEntries}
          loadingMore={searchMoreLoading}
          wells={wells}
          countries={countryData?.countries ?? []}
          hiddenSources={disabledSources}
          countryFilter={layers.countries}
          onPick={(p) => (p.type === 'prices' ? (p.history ? openPriceHistory('total') : openPrices()) : onSearchPick(p))}
          placeholder={mobile || mapNarrow ? 'Fields, companies, countries…' : undefined}
          jumps={jumps}
          onJump={(j) => { setBrowse(null); setPlace(`b:${j.id}`); }}
          onFocus={() => {
            wantSearch();
            // phones: room for the results and the keyboard
            if (mobile) limitSheet('peek');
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
              {' '}· {company.fields.length} field{company.fields.length === 1 ? '' : 's'} · {oeText(msm3ToKboed(company.equity12, 365))} equity
            </span>
            <button onClick={() => setCompanyId(null)} aria-label="Clear company focus" title="Show everything again">✕</button>
          </div>
        )}
        {tradeShown && <TradeCrumbs country={countryCode ? { code: countryCode, name: tradeCountryName ?? countryCode } : null} region={tradeRegionId} onRegion={toTradeRegion} onWorld={() => letTradeGo.current()} />}
        {!company && !tradeShown && focusCountry && (
          <div className="focus-chip">
            <b className="chip-name">{countryName(focusCountry)}</b>
            <span className="chip-more"> · infrastructure in the country</span>{' '}
            {star({ kind: 'country', id: focusCountry, name: countryName(focusCountry), sub: 'Oil & gas infrastructure' }, 'country')}
            <ShareButton target={{ where: `c:${focusCountry}` }} name={countryName(focusCountry)} sub="Oil & gas infrastructure" what="country" />
            <button className="chip-link" onClick={() => openReport(focusCountry)}>Report ›</button>
            {focusIso3 && <button className="chip-link" onClick={() => pickCountry(focusIso3, false, false)} aria-label="Countries and trade">{mobile ? 'Trade' : 'Countries & trade'} ›</button>}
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

      {/* phones: a finger lands just above the sheet as often as on its edge */}
      {mobile && <div className="sheet-grip" data-sheet-toggle {...sheet.headProps} aria-hidden />}
      <aside className={`sidebar ${panelOpen ? 'open' : 'closed'}${selected ? ' has-detail' : ''}`} aria-hidden={!panelOpen}>
        {mobile ? (
          <SheetHead snap={sheet.snap} headProps={sheet.headProps} onToggle={sheet.toggle} onClose={() => setSheet('peek')} open={lowered}>
            <TabBar tabShown={tabShown} onTab={tapTab} />
          </SheetHead>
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
              backLabel={openedFromName}
              onClose={() => goBack(() => setSelectedId(null))}
              onPickSite={(id) => pick(id)}
              onFly={(lon, lat) => { if (full) closeFull(); limitSheet('half'); setFlyTo({ bbox: [lon, lat, lon, lat], key: Date.now(), zoom: 9 }); }}
              star={<span className="head-actions">{vesselStar(vesselMmsi)}{fullButton}</span>}
            />
          ) : selected ? (
            <FeatureDetail wide={wide} onShow={hasPosition(marked?.box) ? showSelected : undefined} emissions={emissions} star={<span className="head-actions">{featureStar(selected)}{fullButton}</span>} props={selected} region={selectedRegion} index={index.current} onPick={pick} onPickCompany={pickCompany} onClose={() => goBack(() => setSelectedId(null))} backLabel={openedFromName} />
          ) : tab === 'more' ? (
            <div className="panel-body more-tab">
              <MoreMenu basemap={layers.basemap} onBasemap={(basemap) => setLayers((l) => ({ ...l, basemap }))} onAboutData={() => setAboutOpen(true)} onTour={stops.length >= 2 ? startTour : undefined} onHistory={openHistory} onInsights={() => openInsights(null)} onGuide={startGuide} />
            </div>
          ) : tab === 'insights' ? (
            <Insights {...insights} countries={countryData} code={insightsOf} onCountry={openInsights} onSee={openInsightLink} onEvent={openInsightEvent} />
          ) : tab === 'explore' && lens === 'history' ? (
            <History data={historyData} error={historyError} state={hist} event={activeEvent} onChange={patchHist} onPickEvent={pickEvent} prices={prices === 'missing' ? null : prices} pricesWanted={pricesWanted} onShowField={(id) => pick(id)} />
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
          ) : tab === 'explore' && lens === 'energy' && pricesOpen ? (
            <Prices live={livePrices} onBack={panelUp} onHistory={openPriceHistory} />
          ) : tab === 'explore' && lens === 'energy' ? (
            <Countries
              data={countryData}
              error={countryDataError}
              selected={countryCode}
              onSelect={(code) => { leaveTradePage(); pickCountry(code, true); }}
              region={tradeRegionId}
              onRegion={(id) => { leaveTradePage(); pickTradeRegion(id); }}
              onUp={panelUp}
              dark={darkMap(layers)}
              light={{ hover: flowHover, pinned: flowPinned, onHover: setFlowHover, onPin: pinFlow }}
              world={mapLayers.world}
              onWorldChange={setWorld}
              onShowWorld={() => { if (full) closeFull(); showWorld(); }}
              emissions={emissions}
              priceRow={livePrices && livePrices !== 'missing' && <PriceRow live={livePrices} fuel={mapLayers.world.fuel} onOpen={openPrices} />}
              onInsights={openInsights}
              onEmissionsReport={countryIso2 ? () => openReport(countryIso2, 'emissions') : undefined}
            />
          ) : tab === 'explore' && lens === 'emissions' ? (
            <Emissions
              view={view}
              flaring={mapLayers.visible.flaring}
              emissions={mapLayers.visible.emissions}
              storage={mapLayers.visible.storage}
              hasSites={!!tileIndex?.layerSources.includes(SITE_SOURCE)}
              totals={tileIndex?.totals}
              onPick={(src, kind) => pick(src.id, { id: src.id, name: src.name, kind, region: src.region ?? '', bbox: [src.lon, src.lat, src.lon, src.lat], country: src.country ?? '', sub: '', weight: 0, key: '' })}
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
                basisKind={placeData?.kind ?? 'mixed'}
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
                  note={!mobile ? 'below' : figuresOpen ? 'top' : 'closed'}
                  onAboutData={() => setAboutOpen(true)}
                  energy={placeEnergy}
                  basisKind={placeData?.kind ?? 'mixed'}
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
                      <button className="btn primary" onClick={() => { dismissNearPrompt(); onLocate(); }}>Show</button>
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
        <SwipeLabel back={backName} forward={forward?.name ?? ''} />
        {!mobile && panelOpen && !full && <PanelResizer width={panelW} win={winW} left={safeLeft} rootRef={sheet.rootRef} onWidth={setPanelW} onFull={() => { if (canFull) openFull(); }} />}
      </aside>

      {reportKey && (
        <PlaceReport
          key={report ?? ''}
          kind={reportKey.kind}
          name={reportKey.kind === 'basin' ? basins?.basins.find((b) => b.id === reportKey.id)?.name ?? reportKey.id : countryName(reportKey.id)}
          basis={reportBasis?.text ?? ''}
          basisKind={reportBasis?.kind ?? 'mixed'}
          fields={browseFile === 'missing' ? 'missing' : reportFields}
          discoveries={reportDiscoveries}
          history={reportHistory}
          official={reportOfficial}
          emissions={emissions}
          emissionsOf={(emissions && emissions !== 'missing' && emissions.countries.find((c) => c.code === reportIso3)) || null}
          initialTab={reportTab}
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
          compact={mobile || safeLeft + winW - leftInset < 760}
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

      {proximity.alert && <ProximityToast alert={proximity.alert} alertKm={alertKm} onShow={(item) => { pickNearby(item); proximity.dismiss(); }} onDismiss={proximity.dismiss} />}

      {guideShown && (
        <Guide
          step={guide.step}
          touch={mobile || window.matchMedia('(pointer: coarse)').matches}
          focus={guide.asked}
          onNext={() => {
            // phones: an open object's name stands where the tabs are, which the last step is about
            if (mobile && GUIDE_STEPS[guide.step + 1]?.id === 'panels') setSelectedId(null);
            nextStep();
          }}
          onClose={closeGuide}
          onTour={stops.length >= 2 ? () => { closeGuide(); startTour(); } : undefined}
        />
      )}

      {/* over the map while touring: a click or tap anywhere ends the tour, and the map can't be dragged off course */}
      {tour && <div className="tour-catcher" onClick={endTour} aria-hidden />}
      {tour && stops[tour.i] && (
        <Tour
          stop={stops[tour.i]}
          index={tour.i}
          count={stops.length}
          playing={tour.playing}
          onPrev={() => stepTo(-1)}
          onNext={() => stepTo(1)}
          onPlay={togglePlaying}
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
          onGuide={startGuide}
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
      <HintLayer />
    </div>
  );
}
