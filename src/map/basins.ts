import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';
import { LABEL_FONT } from './basemap';
import { TERMINALS } from '../config/terminals';

/**
 * The zoomed-out overview: one labelled bubble per big producing basin ("Permian Basin · 12.2 Mboe/d"),
 * from tiles/lookup/basins.json (scripts/basins.mjs + build-tiles.mjs). Below BASIN_UNTIL they replace the
 * per-hub bubbles, platform icons and tankers, so the first look at the world shows where the oil and gas come
 * from and how much; zooming in (or clicking a basin) hands over to the detailed layers.
 */
export interface Basin {
  id: string;
  name: string;
  lon: number;
  lat: number;
  bbox: [number, number, number, number];
  kboed: number;
  fields: number;
  top: string[];
  countries: string[];
}
export interface BasinsFile {
  totalKboed: number;
  basins: Basin[];
}

export const BASIN_SOURCE = 'basins';
export const BASIN_UNTIL = 4;
export const BASIN_LAYER_IDS = ['basins-circle', 'basins-label'];
/** layers that wait until the basins hand over: platform & plant icons, and the tankers */
export const DETAIL_LAYERS = ['facilities-icon', 'downstream-icon', 'subsea-icon'];

export interface BasinFeatureProps {
  id: string;
  name: string;
  kboed: number;
  /** "12.2 Mboe/d" */
  value: string;
  fields: number;
  top: string;
  bb: string;
}

export const fmtMboed = (kboed: number) => (kboed >= 1000 ? `${(kboed / 1000).toFixed(1)} Mboe/d` : `${Math.round(kboed)} kboe/d`);

export function basinFeatures(file: BasinsFile): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: file.basins.map((b, i) => ({
      type: 'Feature',
      id: i,
      geometry: { type: 'Point', coordinates: [b.lon, b.lat] },
      properties: { id: b.id, name: b.name, kboed: b.kboed, value: fmtMboed(b.kboed), fields: b.fields, top: b.top.join(', '), bb: b.bbox.join(',') } satisfies BasinFeatureProps,
    })),
  };
}

export const TERMINAL_SOURCE = 'export-terminals';
export const TERMINAL_LAYER_IDS = ['terminals-icon'];

/** The largest export terminals and LNG plants (src/config/terminals.ts) as points. */
export function terminalFeatures(): GeoJSON.FeatureCollection<GeoJSON.Point, { name: string; kind: string; country: string }> {
  return {
    type: 'FeatureCollection',
    features: TERMINALS.map((t) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [t.lon, t.lat] }, properties: { name: t.name, kind: t.kind, country: t.country } })),
  };
}

/** Small terminal icons with names, at world zoom only (they hand over to the facilities with the basins). */
export function terminalLayers(dark: boolean): LayerSpecification[] {
  return [
    {
      id: 'terminals-icon',
      type: 'symbol',
      source: TERMINAL_SOURCE,
      maxzoom: BASIN_UNTIL,
      layout: {
        'icon-image': ['match', ['get', 'kind'], 'lng', 'fc-lng', 'fc-terminal'] as unknown as ExpressionSpecification,
        'icon-size': 0.5,
        'icon-allow-overlap': true,
        'text-field': ['step', ['zoom'], '', 2, ['get', 'name']] as unknown as ExpressionSpecification,
        'text-font': LABEL_FONT,
        'text-size': 10,
        'text-offset': [0, 0.9],
        'text-anchor': 'top',
        'text-optional': true,
      },
      paint: { 'text-color': dark ? '#cbd5e1' : '#475569', 'text-halo-color': dark ? '#0b1020' : '#ffffff', 'text-halo-width': 1.2 },
    },
  ];
}

export function basinLayers(dark: boolean): LayerSpecification[] {
  const ink = dark ? '#fbbf24' : '#b45309';
  const halo = dark ? '#0b1020' : '#ffffff';
  const text = dark ? '#f8fafc' : '#1e293b';
  const hover = (a: number, b: number) => ['case', ['boolean', ['feature-state', 'hover'], false], a, b] as unknown as ExpressionSpecification;
  // area ∝ production: the Permian (~12 Mboe/d) about 38 px across at world zoom, a 0.4 Mboe/d basin about 7
  const radius = ['interpolate', ['exponential', 1.6], ['zoom'], 0, ['*', ['sqrt', ['get', 'kboed']], 0.22], 2, ['*', ['sqrt', ['get', 'kboed']], 0.34], BASIN_UNTIL, ['*', ['sqrt', ['get', 'kboed']], 0.6]];
  return [
    {
      id: 'basins-circle',
      type: 'circle',
      source: BASIN_SOURCE,
      maxzoom: BASIN_UNTIL,
      layout: { 'circle-sort-key': ['-', 0, ['get', 'kboed']] as unknown as ExpressionSpecification },
      paint: {
        'circle-radius': radius as unknown as ExpressionSpecification,
        'circle-color': ink,
        'circle-opacity': hover(0.42, 0.24),
        'circle-stroke-color': ink,
        'circle-stroke-width': hover(2.5, 1.5),
        'circle-stroke-opacity': 0.9,
      },
    } as LayerSpecification,
    {
      id: 'basins-label',
      type: 'symbol',
      source: BASIN_SOURCE,
      maxzoom: BASIN_UNTIL,
      layout: {
        'text-field': ['format', ['get', 'name'], { 'font-scale': 1 }, '\n', {}, ['get', 'value'], { 'font-scale': 0.88 }] as unknown as ExpressionSpecification,
        'text-font': LABEL_FONT,
        'text-size': ['interpolate', ['linear'], ['zoom'], 0, 10, 2, 11.5, BASIN_UNTIL, 13] as unknown as ExpressionSpecification,
        'text-max-width': 9,
        'text-line-height': 1.15,
        'text-optional': true,
        // in crowded areas (the Gulf) a label may move beside its bubble rather than disappear
        'text-variable-anchor': ['center', 'top', 'bottom', 'left', 'right'],
        'text-radial-offset': 0.9,
        'text-justify': 'auto',
        // the biggest basins win where labels collide; smaller ones appear as you zoom in
        'symbol-sort-key': ['-', 0, ['get', 'kboed']] as unknown as ExpressionSpecification,
      },
      paint: { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': 1.6 },
    } as LayerSpecification,
  ];
}
