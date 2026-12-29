// Harta 3D: macheta orașului, minutele de mers, traseul și „tu”.
import * as ml from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { dist, toLL, type P, type Path } from './graf';
import { bucata, punct, scurt } from './ghid';
import { catOf, gz, url, type Baza, type Loc } from './date';
import { FC, MPP, TEME, line, stil as deseneaza, type Stil } from './stiluri';

ml.setWorkerUrl(workerUrl);
export const LINII: Record<string, string> = { M1: '#F5C400', M2: '#1433E6', M3: '#E0262B', M4: '#1F9D55', M5: '#F27A1A' };
/** cutia albă, rotunjită, din spatele numelor */
function cutie() {
  const s = 3, w = 24 * s, c = document.createElement('canvas'); c.width = c.height = w; const x = c.getContext('2d')!;
  x.shadowColor = '#12141C55'; x.shadowBlur = 3 * s; x.shadowOffsetY = s; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(4 * s, 4 * s, 16 * s, 16 * s, 5 * s); x.fill();
  return { data: x.getImageData(0, 0, w, w), opt: { pixelRatio: s, stretchX: [[10 * s, 14 * s]] as [number, number][], stretchY: [[10 * s, 14 * s]] as [number, number][], content: [6 * s, 6 * s, 18 * s, 18 * s] as [number, number, number, number] } };
}

/** pe hartă numele lungi se scurtează la un cuvânt întreg; în listă rămân întregi */
const peHarta = (n: string) => (n.length <= 26 ? n : n.slice(0, 24).replace(/\s+\S*$/, '').replace(/[\s,–-]+(and|și|si|de|la|&)?$/i, '') + '…');

export interface Ace { x: Loc; mare: boolean; t?: string }

export class Harta {
  map: ml.Map; gata: Promise<void>;
  private tu: ml.Marker; private tuEl: HTMLElement; private eticheta: HTMLElement;
  private pad = { top: 60, bottom: 300, left: 0, right: 0 }; private joase = false; private poze = false; private eu: P | null = null;
  private ace: Ace[] = []; private izo = FC(); private raza = 10; private izoOn = true; private ruta: { path: Path; along: number } | null = null; private lin: GeoJSON.Feature[] = [];
  onPin: (x: Loc) => void = () => {}; onMuta: () => void = () => {}; onGol: () => void = () => {};

  /** true cât timp are degetul pe hartă: atunci harta nu mai fuge după tine */
  private atins = 0; private pt = 60; zn = 17.4;

  constructor(private el: HTMLElement, private baza: Baza, private noapte: boolean, public stil: Stil, public plat: boolean) {
    const z = baza.meta.zona; el.style.background = this.T.fond;
    ml.addProtocol('oras', async (r, a) => {
      const k = r.url.replace('oras://', '');
      if (!Harta.placi.has(k)) return { data: new ArrayBuffer(0) };
      return { data: await gz(url(`harta/${k}.gz`), a.signal) };
    });
    this.map = new ml.Map({
      container: el, style: deseneaza(this.T, z), center: toLL([0, 0]), zoom: 14, pitch: this.inc(48), minZoom: 11.6, maxZoom: 19, maxPitch: 66,
      maxBounds: [[z[0] - .03, z[1] - .03], [z[2] + .03, z[3] + .03]], attributionControl: false, dragRotate: true, pitchWithRotate: false, fadeDuration: 120, canvasContextAttributes: { antialias: true }, pixelRatio: Math.min(devicePixelRatio, 2),
    });
    this.map.touchZoomRotate.enable(); this.map.keyboard.disable();
    this.gata = new Promise(ok => this.map.once('load', () => ok()));
    this.map.on('style.load', () => this.pune()); this.map.setMissingStyleImageResolver(n => this.imagine(n));
    this.map.on('error', e => console.warn('harta:', e.error?.message));
    this.tuEl = document.createElement('div'); this.tuEl.className = 'tu'; this.tuEl.innerHTML = `<i></i><img src="${url('sprite/pion.png')}" alt="Tu"><b></b>`;
    this.eticheta = this.tuEl.querySelector('b')!;
    this.tu = new ml.Marker({ element: this.tuEl, anchor: 'bottom', pitchAlignment: 'viewport', offset: [0, 4], subpixelPositioning: true });
    if (this.plat) this.map.touchPitch.disable();
    this.map.on('dragstart', () => this.onMuta());
    const pe = (e: ml.MapTouchEvent) => { this.atins = e.originalEvent.touches.length; }, gata = (e: ml.MapTouchEvent) => { this.atins = e.originalEvent.touches.length; this.zn = Math.max(15, Math.min(18.6, this.map.getZoom())); };
    this.map.on('touchstart', pe); this.map.on('touchend', gata); this.map.on('touchcancel', gata);
    this.map.on('mousedown', () => { this.atins = 1; }); addEventListener('mouseup', () => { this.atins = 0; }); this.map.on('wheel', () => { this.zn = this.map.getZoom(); });
    this.map.on('click', e => {
      const b: [ml.PointLike, ml.PointLike] = [[e.point.x - 16, e.point.y - 6], [e.point.x + 16, e.point.y + 30]];
      const f = this.map.queryRenderedFeatures(b, { layers: ['ace', 'etichete'] })[0];
      const a = f && this.ace[f.properties.r as number]; if (a) this.onPin(a.x); else this.onGol();
    });
  }
  static placi = new Set<string>();
  private get T() { return TEME[this.stil === 'macheta' && this.noapte ? 'machetaN' : this.stil]; }
  /** înclinarea camerei: în 2D privim drept de sus */
  private inc(p: number) { return this.plat ? 0 : p; }
  tema(noapte: boolean, stilNou = this.stil) {
    const T = this.T; this.noapte = noapte; this.stil = stilNou; if (this.T === T) return;
    this.el.style.background = this.T.fond; this.rand++; this.poze = false; this.map.setStyle(deseneaza(this.T, this.baza.meta.zona), { diff: false });
  }
  /** de sus sau în perspectivă */
  vedere(plat: boolean) {
    this.plat = plat; plat ? this.map.touchPitch.disable() : this.map.touchPitch.enable(); this.inaltimi();
    this.map.easeTo({ pitch: this.inc(50), duration: 600 });
  }

  private imagini = new Map<string, ImageBitmap | HTMLImageElement>(); private rand = 0;
  private imagine(n: string) {
    const m = this.map; if (m.hasImage(n)) return;
    if (n === 'gol') m.addImage(n, { width: 34, height: 58, data: new Uint8Array(34 * 58 * 4) });
    else if (n === 'cutie') { const c = cutie(); m.addImage(n, c.data, c.opt); }
    else { const i = this.imagini.get(n); if (i) m.addImage(n, i, { pixelRatio: 3 }); }
  }
  /** pune la loc tot ce ține de aplicație, după fiecare schimbare de hartă */
  private async pune() {
    const m = this.map, rand = ++this.rand; this.poze = false;
    this.src('izo', this.izo); this.arataRaza(this.raza, this.izoOn); this.deseneazaRuta(); this.src('linii', FC(this.lin)); this.inaltimi();
    await Promise.all(['ac-re', 'ac-ma', 'ac-tr', 'ac-fa', 'ac-al', 'metrou'].filter(n => !this.imagini.has(n)).map(async n => { this.imagini.set(n, (await m.loadImage(url(`sprite/${n}.png`))).data); }));
    if (rand !== this.rand) return; // între timp a fost aleasă altă hartă
    for (const n of ['gol', 'cutie', ...this.imagini.keys()]) this.imagine(n);
    this.poze = true; this.deseneazaAce(); this.obstacol();
  }
  private src(id: string, d: GeoJSON.FeatureCollection) { if (!this.poze && (id === 'ace' || id === 'eu')) return; (this.map.getSource(id) as ml.GeoJSONSource | undefined)?.setData(d); }

  padding(top: number, bottom: number, right = 0) { this.pad = { top, bottom, left: 0, right }; }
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
    const e = this.ace.filter(a => a.t).map(a => a.x.pts[0][0]), x0 = Math.min(...e, this.eu?.[0] ?? e[0]), lat = Math.max(...e, this.eu?.[0] ?? e[0]) - x0;
    const parte = (x: number) => (e.length < 2 || !lat ? 0 : (x - x0) / lat > .58 ? 1 : (x - x0) / lat < .3 ? 0 : 2); // pe ce parte a ecranului e acul
    this.src('ace', FC(this.ace.map(({ x, mare, t }, r) => ({ type: 'Feature', properties: { r, i: x.mod === 'm' ? 'metrou' : 'ac-' + (catOf(x.sub)?.pin ?? 'al'), s: mare ? 1 : .5, ...(t ? { t: peHarta(t), d: e.length < 2 ? 2 : parte(x.pts[0][0]) } : {}) }, geometry: { type: 'Point', coordinates: toLL(x.pts[0]) } }))));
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
    const z = Math.log2(MPP / ((min * 80 * .7) / (Math.min(w, Math.max(200, h) * (this.plat ? .98 : 1.25)) * .46)));
    this.map.easeTo({ center: toLL(p), zoom: Math.max(12.6, Math.min(16.4, z)), pitch: this.inc(48), bearing: 0, padding: this.pad, duration: ms });
  }
  /** potrivește punctele în fereastra dintre bara de sus și panou */
  incadreaza(ps: P[], { bearing = 0, pitch = 40, max = 16.8, ms = 800 } = {}) {
    pitch = this.inc(pitch);
    const b = (bearing * Math.PI) / 180, c = Math.cos(b), s = Math.sin(b), X = ps.map(p => p[0] * c - p[1] * s), Y = ps.map(p => p[0] * s + p[1] * c);
    const x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), el = this.map.getContainer();
    const w = Math.max(120, el.clientWidth - 140 - this.pad.right), h = Math.max(90, el.clientHeight - this.pad.top - this.pad.bottom - 128);
    const mpp = Math.max((x1 - x0) / w, ((y1 - y0) * Math.cos((pitch * Math.PI) / 180) * 1.12) / h, .01), x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    this.map.easeTo({ center: toLL([x * c + y * s, y * c - x * s]), zoom: Math.max(11.8, Math.min(max, Math.log2(MPP / mpp))), bearing, pitch, padding: this.pad, duration: ms });
  }
  aproapeDe(p: P, zoom = 16.4) { this.map.easeTo({ center: toLL(p), zoom, pitch: this.inc(52), padding: this.pad, duration: 700 }); }
  urmareste(p: P, bearing: number, dt: number) {
    if (this.atins) return; this.pt += (this.inc(60) - this.pt) * (1 - Math.exp(-dt / 220));
    const liber = this.map.getContainer().clientHeight - this.pad.top - this.pad.bottom, z = this.map.getZoom();
    this.map.jumpTo({ center: toLL(p), bearing, zoom: Math.abs(z - this.zn) > 2 ? this.zn : z + (this.zn - z) * (1 - Math.exp(-dt / 260)), pitch: this.pt, padding: { ...this.pad, top: this.pad.top + liber * (this.plat ? .2 : .36) } });
  }
  centru(): P { const c = this.map.unproject([this.map.getContainer().clientWidth / 2, this.pad.top + (this.map.getContainer().clientHeight - this.pad.top - this.pad.bottom) / 2]); return [c.lng, c.lat]; }
  /** În navigare clădirile rămân joase, ca să nu acopere strada pe care mergi. */
  jos(da: boolean) { if (da !== this.joase) { this.joase = da; this.inaltimi(); } }
  private inaltimi() {
    const m = this.map; if (!m.getLayer('cladiri')) return; const j = this.joase;
    m.setPaintProperty('cladiri', 'fill-extrusion-height', j ? ['min', ['get', 'h'], ['+', 5, ['*', ['get', 'h'], .07]]] as any : ['get', 'h']);
    m.setPaintProperty('copaci', 'fill-extrusion-height', j ? ['*', ['get', 'h'], .7] as any : ['get', 'h']);
    m.setPaintProperty('umbre', 'fill-opacity', this.T.umbraO * (j ? .4 : 1));
    for (const [id, da] of [['cladiri', !this.plat], ['copaci', !this.plat], ['umbre', !this.plat], ['plat', this.plat]] as const) m.setLayoutProperty(id, 'visibility', da ? 'visible' : 'none');
  }
}
export { punct };
