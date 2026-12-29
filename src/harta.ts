// Harta 3D: macheta orașului, minutele de mers, traseul și „tu”.
import * as ml from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { dist, toLL, type P, type Path } from './graf';
import { bucata, punct, scurt } from './ghid';
import { catOf, gz, url, type Baza, type Loc } from './date';

ml.setWorkerUrl(workerUrl);
export const LINII: Record<string, string> = { M1: '#F5C400', M2: '#1433E6', M3: '#E0262B', M4: '#1F9D55', M5: '#F27A1A' };
const ZI = { fond: '#D6DAE0', drum: '#F2F3F5', alee: '#E3E6EA', verde: '#BCCFAB', apa: '#93BAD3', piata: '#F1EFEA', umbra: '#2A3A66', umbraO: .17, casa: ['#F6F6F7', '#F1F2F4', '#EEEFF2', '#F4F3F2'], copac: '#93B37D', sina: '#C7CCD4', text: '#12141C', halou: '#F2F3F5', lumina: .3, cerc: ['#0A24D0', '#2B4BF2', '#7D95FF', '#C3CEFF'], ruta: '#1433E6' };
const NOAPTE: typeof ZI = { fond: '#161C30', drum: '#2E3857', alee: '#242D49', verde: '#1D3330', apa: '#123351', piata: '#222A44', umbra: '#05070F', umbraO: .42, casa: ['#3A4568', '#37425F', '#343F60', '#3C4766'], copac: '#2C4F41', sina: '#434E70', text: '#E8ECF8', halou: '#161C30', lumina: .3, cerc: ['#93A8FF', '#5F7BFA', '#3A53C9', '#28387F'], ruta: '#7E97FF' };
const MPP = 55893; // metri pe pixel la zoom 0, la latitudinea Bucureștiului
const lat = (extra = 0): any => ['interpolate', ['exponential', 2], ['zoom'], 10, ['*', ['+', ['get', 'w'], extra], 2 ** 10 / MPP], 20, ['*', ['+', ['get', 'w'], extra], 2 ** 20 / MPP]];
const met = (m: number, min = 0): any => ['interpolate', ['exponential', 2], ['zoom'], 10, Math.max(min, m * 2 ** 10 / MPP), 13, Math.max(min, m * 2 ** 13 / MPP), 15, Math.max(min, m * 2 ** 15 / MPP), 20, m * 2 ** 20 / MPP];
const FC = (features: GeoJSON.Feature[] = []): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features });
const line = (p: P[], properties = {}): GeoJSON.Feature => ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates: p } });

function stil(T: typeof ZI, zona: number[]): ml.StyleSpecification {
  const geo = (data = FC()) => ({ type: 'geojson' as const, data, tolerance: .2 });
  return {
    version: 8, light: { anchor: 'map', color: '#FFFFFF', intensity: T.lumina, position: [1.3, 235, 42] }, transition: { duration: 0, delay: 0 },
    sources: { oras: { type: 'vector', tiles: ['oras://{z}/{x}/{y}'], minzoom: 11, maxzoom: 14, bounds: zona as any }, izo: geo(), linii: geo(), ruta: geo(), ace: geo(), eu: geo() },
    layers: [
      { id: 'fond', type: 'background', paint: { 'background-color': T.fond } },
      { id: 'verde', type: 'fill', source: 'oras', 'source-layer': 'verde', paint: { 'fill-color': T.verde } },
      { id: 'apa', type: 'fill', source: 'oras', 'source-layer': 'apa', paint: { 'fill-color': T.apa } },
      { id: 'piete', type: 'fill', source: 'oras', 'source-layer': 'piete', paint: { 'fill-color': T.piata } },
      { id: 'alei', type: 'line', source: 'oras', 'source-layer': 'strazi', minzoom: 14.5, filter: ['==', ['get', 'k'], 6], layout: { 'line-cap': 'round' }, paint: { 'line-color': T.alee, 'line-width': lat() } },
      { id: 'drumuri', type: 'line', source: 'oras', 'source-layer': 'strazi', filter: ['<', ['get', 'k'], 6], layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['-', 0, ['get', 'k']] }, paint: { 'line-color': T.drum, 'line-width': lat() } },
      { id: 'sine', type: 'line', source: 'oras', 'source-layer': 'sine', minzoom: 14, paint: { 'line-color': T.sina, 'line-width': ['interpolate', ['linear'], ['zoom'], 14, .6, 18, 2] } },
      { id: 'izo', type: 'line', source: 'izo', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': T.cerc[1], 'line-width': ['interpolate', ['exponential', 2], ['zoom'], 12, ['match', ['get', 'k'], 0, 1.6, .7], 14, ['match', ['get', 'k'], 0, 3.6, 1.2], 16, ['match', ['get', 'k'], 0, 8.5, 2.6], 18, ['match', ['get', 'k'], 0, 26, 8]] } },
      { id: 'umbre', type: 'fill', source: 'oras', 'source-layer': 'umbre', paint: { 'fill-color': T.umbra, 'fill-opacity': T.umbraO, 'fill-antialias': false } },
      { id: 'linii', type: 'line', source: 'linii', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3.5, 15, 7], 'line-offset': ['get', 'o'] } },
      { id: 'ruta-parcurs', type: 'line', source: 'ruta', filter: ['==', ['get', 'k'], 'gata'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': T.sina, 'line-width': met(5, 4) } },
      { id: 'ruta', type: 'line', source: 'ruta', filter: ['==', ['get', 'k'], 'drum'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': T.ruta, 'line-width': met(6, 6) } },
      { id: 'cladiri', type: 'fill-extrusion', source: 'oras', 'source-layer': 'cladiri', paint: { 'fill-extrusion-color': ['match', ['get', 't'], 0, T.casa[0], 1, T.casa[1], 2, T.casa[2], T.casa[3]], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-vertical-gradient': true } },
      { id: 'copaci', type: 'fill-extrusion', source: 'oras', 'source-layer': 'copaci', minzoom: 15.2, paint: { 'fill-extrusion-color': T.copac, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': 1.6 } },
      // traseul se ghicește și prin clădiri, ca să nu-l pierzi după un bloc
      { id: 'ruta-peste', type: 'line', source: 'ruta', filter: ['==', ['get', 'k'], 'drum'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': T.ruta, 'line-width': met(6, 6), 'line-opacity': .3 } },
      { id: 'nume', type: 'symbol', source: 'oras', 'source-layer': 'strazi', minzoom: 15.4, filter: ['all', ['<', ['get', 'k'], 5], ['has', 'n']], layout: { 'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-font': ['Mona Harta Semibold'], 'text-size': 12.5, 'symbol-spacing': 380, 'text-max-angle': 30, 'text-padding': 12 }, paint: { 'text-color': T.text, 'text-halo-color': T.halou, 'text-halo-width': 1.6, 'text-opacity': .82 } },
      { id: 'ace', type: 'symbol', source: 'ace', layout: { 'icon-image': ['get', 'i'], 'icon-size': ['get', 's'], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-z-order': 'viewport-y', 'text-optional': true } },
      { id: 'etichete', type: 'symbol', source: 'ace', filter: ['has', 't'], layout: { 'text-field': ['get', 't'], 'text-font': ['Mona Harta Bold'], 'text-size': 13.5, // numele stă spre mijlocul ecranului, ca să nu iasă din el
        'text-variable-anchor-offset': ['case', ['==', ['get', 'd'], 1], ['literal', ['right', [-1.15, -2.1], 'top', [0, .5], 'left', [1.15, -2.1]]], ['literal', ['left', [1.15, -2.1], 'top', [0, .5], 'right', [-1.15, -2.1]]]] as any, 'text-justify': 'auto', 'text-max-width': 14, 'icon-image': 'cutie', 'icon-text-fit': 'both', 'icon-text-fit-padding': [3, 6, 3, 6], 'symbol-sort-key': ['get', 'r'], 'text-padding': 5, 'icon-padding': 3 }, paint: { 'text-color': '#12141C' } },
      { id: 'eu', type: 'symbol', source: 'eu', layout: { 'icon-image': 'gol', 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-padding': 2 }, paint: { 'icon-opacity': 0 } },
    ],
  };
}

/** cutia albă, rotunjită, din spatele numelor */
function cutie() {
  const s = 3, w = 24 * s, c = document.createElement('canvas'); c.width = c.height = w; const x = c.getContext('2d')!;
  x.shadowColor = '#12141C55'; x.shadowBlur = 3 * s; x.shadowOffsetY = s; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(4 * s, 4 * s, 16 * s, 16 * s, 5 * s); x.fill();
  return { data: x.getImageData(0, 0, w, w), opt: { pixelRatio: s, stretchX: [[10 * s, 14 * s]] as [number, number][], stretchY: [[10 * s, 14 * s]] as [number, number][], content: [6 * s, 6 * s, 18 * s, 18 * s] as [number, number, number, number] } };
}

export interface Ace { x: Loc; mare: boolean; t?: string }

export class Harta {
  map: ml.Map; gata: Promise<void>;
  private tu: ml.Marker; private tuEl: HTMLElement; private eticheta: HTMLElement;
  private pad = { top: 60, bottom: 300, left: 0, right: 0 }; private noapte = false; private joase = false; private poze = false; private eu: P | null = null;
  private ace: Ace[] = []; private izo = FC(); private raza = 10; private izoOn = true; private ruta: { path: Path; along: number } | null = null; private lin: GeoJSON.Feature[] = [];
  onPin: (x: Loc) => void = () => {}; onMuta: () => void = () => {}; onGol: () => void = () => {};

  constructor(el: HTMLElement, private baza: Baza, noapte: boolean) {
    this.noapte = noapte; const z = baza.meta.zona;
    ml.addProtocol('oras', async (r, a) => {
      const k = r.url.replace('oras://', '');
      if (!Harta.placi.has(k)) return { data: new ArrayBuffer(0) };
      return { data: await gz(url(`harta/${k}.gz`), a.signal) };
    });
    this.map = new ml.Map({
      container: el, style: stil(this.T, z), center: toLL([0, 0]), zoom: 14, pitch: 48, minZoom: 11.6, maxZoom: 19, maxPitch: 66,
      maxBounds: [[z[0] - .03, z[1] - .03], [z[2] + .03, z[3] + .03]], attributionControl: false, dragRotate: true, pitchWithRotate: false, fadeDuration: 120, canvasContextAttributes: { antialias: true }, pixelRatio: Math.min(devicePixelRatio, 2),
    });
    this.map.touchZoomRotate.enable(); this.map.keyboard.disable();
    this.gata = new Promise(ok => this.map.once('load', () => ok()));
    this.map.on('style.load', () => this.pune());
    this.map.on('error', e => console.warn('harta:', e.error?.message));
    this.tuEl = document.createElement('div'); this.tuEl.className = 'tu'; this.tuEl.innerHTML = `<i></i><img src="${url('sprite/pion.png')}" alt="Tu"><b></b>`;
    this.eticheta = this.tuEl.querySelector('b')!;
    this.tu = new ml.Marker({ element: this.tuEl, anchor: 'bottom', pitchAlignment: 'viewport', offset: [0, 4], subpixelPositioning: true });
    this.map.on('dragstart', () => this.onMuta());
    this.map.on('click', e => {
      const b: [ml.PointLike, ml.PointLike] = [[e.point.x - 16, e.point.y - 6], [e.point.x + 16, e.point.y + 30]];
      const f = this.map.queryRenderedFeatures(b, { layers: ['ace', 'etichete'] })[0];
      const a = f && this.ace[f.properties.r as number]; if (a) this.onPin(a.x); else this.onGol();
    });
  }
  static placi = new Set<string>();
  private get T() { return this.noapte ? NOAPTE : ZI; }
  tema(noapte: boolean) { if (noapte === this.noapte) return; this.noapte = noapte; this.map.setStyle(stil(this.T, this.baza.meta.zona), { diff: false }); }

  private async pune() {
    const m = this.map; this.poze = false; if (!m.hasImage('gol')) m.addImage('gol', { width: 34, height: 58, data: new Uint8Array(34 * 58 * 4) });
    for (const n of ['ac-re', 'ac-ma', 'ac-tr', 'ac-fa', 'ac-al', 'metrou']) if (!m.hasImage(n)) { const i = await m.loadImage(url(`sprite/${n}.png`)); if (!m.hasImage(n)) m.addImage(n, i.data, { pixelRatio: 3 }); }
    if (!m.hasImage('cutie')) { const c = cutie(); m.addImage('cutie', c.data, c.opt); }
    this.poze = true;
    this.src('izo', this.izo); this.arataRaza(this.raza, this.izoOn); this.deseneazaAce(); this.deseneazaRuta(); this.src('linii', FC(this.lin)); this.inaltimi(); this.obstacol();
  }
  private src(id: string, d: GeoJSON.FeatureCollection) { if (!this.poze && (id === 'ace' || id === 'eu')) return; (this.map.getSource(id) as ml.GeoJSONSource | undefined)?.setData(d); }

  padding(top: number, bottom: number) { this.pad = { top, bottom, left: 0, right: 0 }; }
  /** pionul e un element HTML; un simbol invizibil ține numele departe de el */
  private obstacol() { this.src('eu', FC(this.eu ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: toLL(this.eu) } }] : [])); }
  tuEsti(p: P, eticheta = '') { if (!this.eu || dist(this.eu, p) > 4) { this.eu = p; this.obstacol(); } this.tu.setLngLat(toLL(p)); if (!this.tuEl.isConnected) this.tu.addTo(this.map); this.eticheta.textContent = scurt(eticheta); this.eticheta.hidden = !eticheta; }
  ascundeTu(da: boolean) { this.tuEl.style.visibility = da ? 'hidden' : ''; }
  izocron(d: GeoJSON.FeatureCollection) { this.izo = d; this.src('izo', d); }
  arataRaza(r: number, on = true) {
    this.raza = r; this.izoOn = on; if (!this.map.getLayer('izo')) return;
    const c = this.T.cerc;
    this.map.setLayoutProperty('izo', 'visibility', on ? 'visible' : 'none');
    if (on) this.map.setPaintProperty('izo', 'line-color', ['step', ['get', 'm'], ['interpolate', ['linear'], ['get', 'm'], 0, c[0], r * .35, c[1], r * .72, c[2], r, c[3]], r + .01, 'rgba(0,0,0,0)'] as any);
  }
  puneAce(a: Ace[]) { this.ace = a; this.deseneazaAce(); }
  private deseneazaAce() {
    const e = this.ace.filter(a => a.t).map(a => a.x.pts[0][0]), mij = e.length > 1 ? (Math.min(...e, this.eu?.[0] ?? e[0]) + Math.max(...e, this.eu?.[0] ?? e[0])) / 2 : Infinity;
    this.src('ace', FC(this.ace.map(({ x, mare, t }, r) => ({ type: 'Feature', properties: { r, i: x.mod === 'm' ? 'metrou' : 'ac-' + (catOf(x.sub)?.pin ?? 'al'), s: mare ? 1 : .5, ...(t ? { t, d: x.pts[0][0] > mij ? 1 : 0 } : {}) }, geometry: { type: 'Point', coordinates: toLL(x.pts[0]) } }))));
  }
  liniiMetrou(tab: string | null) {
    this.lin = tab === null ? [] : Object.entries(this.baza.linii).filter(([k]) => !tab || k === tab).map(([k, p]) => line(p, { c: LINII[k], o: tab ? 0 : k === 'M3' ? 5 : 0 }));
    this.src('linii', FC(this.lin));
  }
  puneRuta(path: Path | null, along = 0) { this.ruta = path && { path, along }; this.deseneazaRuta(); }
  private deseneazaRuta() {
    const r = this.ruta; if (!r) return this.src('ruta', FC());
    const f = [line(bucata(r.path, r.along, r.path.len).map(toLL), { k: 'drum' })];
    if (r.along > 1) f.unshift(line(bucata(r.path, 0, r.along).map(toLL), { k: 'gata' }));
    this.src('ruta', FC(f));
  }

  /** încadrează cercul de minute în jurul tău */
  laRaza(p: P, min: number, ms = 700) {
    const w = this.map.getContainer().clientWidth, h = this.map.getContainer().clientHeight - this.pad.top - this.pad.bottom;
    const z = Math.log2(MPP / ((min * 80 * .7) / (Math.min(w, Math.max(200, h) * 1.25) * .46)));
    this.map.easeTo({ center: toLL(p), zoom: Math.max(12.6, Math.min(16.4, z)), pitch: 48, bearing: 0, padding: this.pad, duration: ms });
  }
  /** potrivește punctele în fereastra dintre bara de sus și panou */
  incadreaza(ps: P[], { bearing = 0, pitch = 40, max = 16.8, ms = 800 } = {}) {
    const b = (bearing * Math.PI) / 180, c = Math.cos(b), s = Math.sin(b), X = ps.map(p => p[0] * c - p[1] * s), Y = ps.map(p => p[0] * s + p[1] * c);
    const x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), el = this.map.getContainer();
    const w = Math.max(120, el.clientWidth - 110), h = Math.max(90, el.clientHeight - this.pad.top - this.pad.bottom - 128);
    const mpp = Math.max((x1 - x0) / w, ((y1 - y0) * Math.cos((pitch * Math.PI) / 180) * 1.12) / h, .01), x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    this.map.easeTo({ center: toLL([x * c + y * s, y * c - x * s]), zoom: Math.max(11.8, Math.min(max, Math.log2(MPP / mpp))), bearing, pitch, padding: this.pad, duration: ms });
  }
  aproapeDe(p: P, zoom = 16.4) { this.map.easeTo({ center: toLL(p), zoom, pitch: 52, padding: this.pad, duration: 700 }); }
  urmareste(p: P, bearing: number, zoom: number, ms = 0) {
    const o = { center: toLL(p), bearing, zoom, pitch: 60, padding: { ...this.pad, top: this.pad.top + (this.map.getContainer().clientHeight - this.pad.top - this.pad.bottom) * .4 } };
    if (ms) this.map.easeTo({ ...o, duration: ms }); else this.map.jumpTo(o);
  }
  centru(): P { const c = this.map.unproject([this.map.getContainer().clientWidth / 2, this.pad.top + (this.map.getContainer().clientHeight - this.pad.top - this.pad.bottom) / 2]); return [c.lng, c.lat]; }
  /** În navigare clădirile rămân joase, ca să nu acopere strada pe care mergi. */
  jos(da: boolean) { if (da !== this.joase) { this.joase = da; this.inaltimi(); } }
  private inaltimi() {
    const m = this.map; if (!m.getLayer('cladiri')) return; const j = this.joase;
    m.setPaintProperty('cladiri', 'fill-extrusion-height', j ? ['min', ['get', 'h'], ['+', 5, ['*', ['get', 'h'], .07]]] as any : ['get', 'h']);
    m.setPaintProperty('copaci', 'fill-extrusion-height', j ? ['*', ['get', 'h'], .7] as any : ['get', 'h']);
    m.setPaintProperty('umbre', 'fill-opacity', this.T.umbraO * (j ? .4 : 1));
  }
  misca(da: boolean) { for (const h of ['dragPan', 'scrollZoom', 'doubleClickZoom', 'touchZoomRotate', 'dragRotate', 'touchPitch'] as const) da ? this.map[h].enable() : this.map[h].disable(); }
}
export { punct };
