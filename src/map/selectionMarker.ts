import maplibregl, { type FilterSpecification, type Map as MLMap } from 'maplibre-gl';
import type { FeatureKind } from '../types';
import { DRAWN_LAYERS, boxCentre, boxPx, nearLon, nearestOnLines, needsMarker, type GeoBox, type LonLat } from './markerCore.ts';

/** The object whose fact box is open. `box` null: its position is not known (yet). */
export interface Marked {
  id: string;
  kind: FeatureKind;
  name: string;
  box: GeoBox | null;
}

const CLASS = 'sel-marker';
/** Is the pointer on the marker rather than on the map under it? */
export const onSelectionMarker = (target: EventTarget | null) => target instanceof Element && !!target.closest(`.${CLASS}`);

/** Half the side of the square around a point in which its icon is looked for. */
const POINT_PX = 8;
const CHECK_MS = 100;
/** scripts/build-tiles.mjs RANKED.pipelines.maxZoom */
const ALL_PIPES_FROM = 7;

/**
 * A ring with the name of the selected object, shown while the map does not draw the object itself large enough to
 * see (markerCore.ts). An HTML marker: above every layer, untouched when the layers are built again, and a real button.
 */
export class SelectionMarker {
  private map: MLMap;
  /** the vector source that holds the pipelines */
  private atlas: string;
  private marker: maplibregl.Marker;
  private el: HTMLButtonElement;
  private label: HTMLSpanElement;
  private target: Marked | null = null;
  private at: LonLat | null = null;
  /** a pipeline's middle, on its line: from the pieces seen so far */
  private onLine: LonLat | null = null;
  private shown = false;
  private timer = 0;

  constructor(map: MLMap, atlas: string, onClick: () => void) {
    this.map = map;
    this.atlas = atlas;
    this.el = document.createElement('button');
    this.el.type = 'button';
    this.el.className = CLASS;
    this.label = document.createElement('span');
    this.label.className = 'sel-name';
    this.el.append(this.label);
    this.el.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
    this.marker = new maplibregl.Marker({ element: this.el });
    map.on('move', this.soon);
    map.on('idle', this.check);
  }

  /** Mark another object, or none. The same one again (its box came in, a ship moved): only its place and name. */
  set(target: Marked | null) {
    if (target?.id !== this.target?.id) this.onLine = null;
    this.target = target;
    this.at = target && boxCentre(target.box);
    if (target) {
      this.label.textContent = target.name;
      // (MapLibre gives every marker the label "Map marker")
      this.el.setAttribute('aria-label', `Show ${target.name} on the map`);
    }
    this.check();
  }

  remove() {
    window.clearTimeout(this.timer);
    this.map.off('move', this.soon);
    this.map.off('idle', this.check);
    this.marker.remove();
  }

  private soon = () => {
    if (!this.timer) this.timer = window.setTimeout(this.check, CHECK_MS);
  };

  private check = () => {
    window.clearTimeout(this.timer);
    this.timer = 0;
    const { target, at } = this;
    if (!target || !at) return this.show(null);
    const zoom = this.map.getZoom();
    let place: LonLat | null = at;
    if (target.kind === 'pipeline') {
      this.onLine = this.linePlace(target.id, at);
      // from here on the tiles hold every pipeline: with none of it in sight it runs somewhere else, not through the middle of its box
      place = this.onLine ?? (zoom >= ALL_PIPES_FROM ? null : at);
    }
    const { area, point } = DRAWN_LAYERS[target.kind];
    const box = target.box!;
    const needed = needsMarker({ zoom, px: boxPx(box, zoom), area: this.drawn(area, box), point: this.drawn(point, box) });
    this.show(needed ? place : null);
  };

  /** Does the map draw the object in one of these layers right now? */
  private drawn(layers: string[], [w, s, e, n]: GeoBox): boolean {
    const there = layers.filter((id) => this.map.getLayer(id));
    if (!there.length) return false;
    const centre = this.map.getCenter().lng;
    const shift = nearLon((w + e) / 2, centre) - (w + e) / 2;
    const corners = [[w, s], [e, s], [e, n], [w, n]].map(([x, y]) => this.map.project([x + shift, y]));
    const xs = corners.map((c) => c.x), ys = corners.map((c) => c.y);
    return this.map.queryRenderedFeatures(
      [[Math.min(...xs) - POINT_PX, Math.min(...ys) - POINT_PX], [Math.max(...xs) + POINT_PX, Math.max(...ys) + POINT_PX]],
      { layers: there, filter: ['==', ['get', 'id'], this.target!.id] as FilterSpecification },
    ).length > 0;
  }

  /** The middle of a pipeline: the point of its line nearest to the middle of its box, better the more of it was seen. */
  private linePlace(id: string, middle: LonLat): LonLat | null {
    if (!this.map.getSource(this.atlas)) return this.onLine;
    const pieces = this.map.querySourceFeatures(this.atlas, { sourceLayer: 'pipelines', filter: ['==', ['get', 'id'], id] as FilterSpecification });
    const lines = pieces.flatMap(({ geometry: g }) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []));
    return nearestOnLines(this.onLine ? [...lines, [this.onLine, this.onLine]] : lines, middle);
  }

  private show(place: LonLat | null) {
    if (place) this.marker.setLngLat(place);
    if (!!place === this.shown) return;
    this.shown = !!place;
    if (place) this.marker.addTo(this.map);
    else this.marker.remove();
  }
}
