// Harta 3D: macheta orașului, minutele de mers, traseul și „tu”.
import * as ml from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { dist, toLL, toM, type P, type Path } from './graf';
import { bucata, punct, scurt } from './ghid';
import { foaieMini } from './icoane';
import { catOf, gz, url, type Baza, type Loc } from './date';
import { aprins, FC, MPP, TEME, line, stil as deseneaza, type Stil } from './stiluri';
import { zonaDeMers, type Contururi } from './zona';
import MINI from './mini.json';
import { CULSV, culoare, initiala, poz, type Salvat } from './salvate';
import { lin, linistit } from './misca';

ml.setWorkerUrl(workerUrl);
export const LINII: Record<string, string> = { M1: '#F5C400', M2: '#1433E6', M3: '#E0262B', M4: '#1F9D55', M5: '#F27A1A' };
/** cutia albă, rotunjită, din spatele numelor */
function cutie() {
  const s = 3, w = 24 * s, c = document.createElement('canvas'); c.width = c.height = w; const x = c.getContext('2d')!;
  x.shadowColor = '#12141C55'; x.shadowBlur = 3 * s; x.shadowOffsetY = s; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(4 * s, 4 * s, 16 * s, 16 * s, 5 * s); x.fill();
  return { data: x.getImageData(0, 0, w, w), opt: { pixelRatio: s, stretchX: [[10 * s, 14 * s]] as [number, number][], stretchY: [[10 * s, 14 * s]] as [number, number][], content: [6 * s, 6 * s, 18 * s, 18 * s] as [number, number, number, number] } };
}

/** semnul mic de metrou de pe hartă */
function emu() {
  const s = 3, w = 24 * s, c = document.createElement('canvas'); c.width = c.height = w; const x = c.getContext('2d')!;
  x.shadowColor = '#12141C66'; x.shadowBlur = 2 * s; x.shadowOffsetY = s; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(2 * s, 2 * s, 20 * s, 20 * s, 6.5 * s); x.fill(); x.shadowColor = 'transparent';
  x.fillStyle = '#1433E6'; x.beginPath(); x.roundRect(3.7 * s, 3.7 * s, 16.6 * s, 16.6 * s, 5 * s); x.fill();
  x.strokeStyle = '#fff'; x.lineWidth = 2.5 * s; x.lineJoin = 'round'; x.lineCap = 'round'; x.beginPath(); x.moveTo(8 * s, 15.6 * s); x.lineTo(8 * s, 8.6 * s); x.lineTo(12 * s, 13.2 * s); x.lineTo(16 * s, 8.6 * s); x.lineTo(16 * s, 15.6 * s); x.stroke();
  return x.getImageData(0, 0, w, w);
}
/** insigna unui loc salvat: casă, servietă sau inițiala numelui */
function insigna(fel: string, c: string, lit: string) {
  const s = 3, w = 34 * s, q = document.createElement('canvas'); q.width = q.height = w; const x = q.getContext('2d')!;
  x.shadowColor = '#12141C66'; x.shadowBlur = 3 * s; x.shadowOffsetY = s; x.fillStyle = '#fff'; x.beginPath(); x.arc(17 * s, 16.5 * s, 14 * s, 0, 7); x.fill(); x.shadowColor = 'transparent'; x.fillStyle = c; x.beginPath(); x.arc(17 * s, 16.5 * s, 11.8 * s, 0, 7); x.fill();
  x.fillStyle = x.strokeStyle = '#fff'; x.lineJoin = 'round'; x.lineWidth = 1.6 * s; const p = (a: [number, number][]) => { x.beginPath(); a.forEach(([i, j], k) => (k ? x.lineTo(i * s, j * s) : x.moveTo(i * s, j * s))); x.closePath(); x.fill(); x.stroke(); };
  if (fel === 'acasa') { p([[17, 10.6], [23, 15.8], [11, 15.8]]); p([[12.9, 16], [21.1, 16], [21.1, 21.6], [12.9, 21.6]]); x.fillStyle = c; x.fillRect(15.5 * s, 17.8 * s, 3 * s, 4.6 * s); }
  else if (fel === 'serviciu') { p([[11.4, 14.4], [22.6, 14.4], [22.6, 21.2], [11.4, 21.2]]); x.strokeRect(14.7 * s, 11.6 * s, 4.6 * s, 3 * s); x.fillStyle = c; x.fillRect(10.6 * s, 17.2 * s, 12.8 * s, 1.1 * s); }
  else { x.font = `750 ${14 * s}px 'Mona Sans Variable', system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(lit, 17 * s, 21.6 * s); }
  return x.getImageData(0, 0, w, w);
}
export const CULORI: Record<string, string> = { re: '#E93C18', ma: '#F5A300', tr: '#1433E6', fa: '#0B8A55', vz: '#A8326E', al: '#4A5163' };

/** pe hartă numele lungi se scurtează la un cuvânt întreg; în listă rămân întregi */
const peHarta = (n: string) => (n.length <= 26 ? n : n.slice(0, 24).replace(/\s+\S*$/, '').replace(/[\s,–-]+(and|și|si|de|la|&)?$/i, '') + '…');

export interface Ace { x: Loc; mare: boolean; t?: string }
/** o bucată de traseu: drum plin (cu culoarea liniei) sau puncte, când mergi pe jos între două mijloace */
export interface Bucata { pts: P[]; k: 'drum' | 'pas'; c?: string }

export class Harta {
  map: ml.Map; gata: Promise<void>;
  private tu: ml.Marker; private tuEl: HTMLElement; private eticheta: HTMLElement;
  private pad = { top: 60, bottom: 300, left: 0, right: 0 }; private joase = false; private poze = false; private eu: P | null = null; private eu2: P | null = null; private con: ml.Marker | null = null;
  private ace: Ace[] = []; private cont: Contururi | null = null; private raza = 10; private izoOn = true; private ruta: { path: Path | null; along: number; k: 'drum' | 'pas'; c?: string; alte: Bucata[] } | null = null; private sv: Salvat[] = []; private lin: GeoJSON.Feature[] = [];
  onPin: (x: Loc) => void = () => {}; onMuta: () => void = () => {}; onGol: () => void = () => {}; onLung: (p: P) => void = () => {}; onSalvat: (id: string) => void = () => {};
  /** degetul mută harta (true) sau harta s-a oprit (false) */
  onTrage: (da: boolean) => void = () => {};

  /** true cât timp are degetul pe hartă: atunci harta nu mai fuge după tine */
  atins = 0; private pt = 60; zn = 17.4;

  constructor(private el: HTMLElement, private baza: Baza, private noapte: boolean, public stil: Stil, public plat: boolean) {
    const z = baza.meta.zona; el.style.background = this.T.fond;
    ml.addProtocol('oras', async (r, a) => {
      const k = r.url.replace('oras://', '');
      if (!Harta.placi.has(k)) return { data: new ArrayBuffer(0) };
      return { data: await gz(url(`harta/${k}.gz`), a.signal) };
    });
    this.map = new ml.Map({
      container: el, style: deseneaza(this.T, z), center: toLL([0, 0]), zoom: 14, pitch: this.inc(48), minZoom: 10.2, maxZoom: 19, maxPitch: 66,
      maxBounds: [[z[0] - .03, z[1] - .03], [z[2] + .03, z[3] + .03]], attributionControl: false, dragRotate: true, pitchWithRotate: false, fadeDuration: 220, canvasContextAttributes: { antialias: true }, pixelRatio: Math.min(devicePixelRatio, 2),
    });
    this.map.touchZoomRotate.enable(); this.map.keyboard.disable();
    this.gata = new Promise(ok => this.map.once('load', () => ok()));
    this.map.on('style.load', () => this.pune()); this.map.setMissingStyleImageResolver(n => this.imagine(n));
    this.map.on('error', e => console.warn('harta:', e.error?.message));
    this.tuEl = document.createElement('div'); this.tuEl.className = 'tu'; this.tuEl.innerHTML = `<i></i><img src="${url('sprite/pion.png')}" alt="Tu"><b></b>`;
    this.eticheta = this.tuEl.querySelector('b')!;
    this.tu = new ml.Marker({ element: this.tuEl, anchor: 'bottom', pitchAlignment: 'viewport', offset: [0, 4], subpixelPositioning: true });
    if (this.plat) this.map.touchPitch.disable();
    this.map.on('dragstart', () => { this.onMuta(); this.onTrage(true); }); this.map.on('moveend', () => this.onTrage(false));
    // apăsare lungă: un ac exact acolo
    let ap = 0; const stop = () => { clearTimeout(ap); ap = 0; };
    this.map.on('touchstart', e => { stop(); if (e.originalEvent.touches.length === 1) ap = window.setTimeout(() => { ap = window.setTimeout(() => { ap = 0; this.lung = performance.now(); this.onLung(toM(e.lngLat.lng, e.lngLat.lat)); }, 90); }, 480); }); // al doilea pas lasă întâi mișcările degetului să ajungă, chiar dacă telefonul e ocupat
    for (const n of ['touchend', 'touchcancel', 'movestart', 'zoomstart', 'rotatestart', 'pitchstart'] as const) this.map.on(n, stop); this.map.on('touchmove', e => { if (Math.hypot(e.point.x - this.ap0.x, e.point.y - this.ap0.y) > 8) stop(); }); this.map.on('touchstart', e => { this.ap0 = e.point; });
    this.map.on('contextmenu', e => { if (performance.now() - this.lung > 900) { this.lung = performance.now(); stop(); this.onLung(toM(e.lngLat.lng, e.lngLat.lat)); } });
    const pe = (e: ml.MapTouchEvent) => { this.atins = e.originalEvent.touches.length; }, gata = (e: ml.MapTouchEvent) => { this.atins = e.originalEvent.touches.length; this.zn = Math.max(15, Math.min(18.6, this.map.getZoom())); };
    this.map.on('touchstart', pe); this.map.on('touchend', gata); this.map.on('touchcancel', gata);
    this.map.on('mousedown', () => { this.atins = 1; }); addEventListener('mouseup', () => { this.atins = 0; }); this.map.on('wheel', () => { this.zn = this.map.getZoom(); });
    this.map.on('click', e => {
      if (performance.now() - this.lung < 700) return;
      const b: [ml.PointLike, ml.PointLike] = [[e.point.x - 16, e.point.y - 6], [e.point.x + 16, e.point.y + 30]];
      const f = this.map.queryRenderedFeatures(b, { layers: ['etichete', 'ace', 'puncte', 'salvate', 'repere-poze', 'metrou'] })[0], l = f?.layer.id;
      if (l === 'salvate') return this.onSalvat(String(f.properties.id));
      const a = !f ? null : l === 'repere-poze' ? this.baza.repere[f.properties.i as number] : l === 'metrou' ? this.baza.statii[f.properties.i as number] : this.ace[f.properties.i as number]?.x; if (a) this.onPin(a); else this.onGol();
    });
  }
  private lung = 0; private ap0 = { x: 0, y: 0 };
  static placi = new Set<string>(); static mb = 0; static fund: string[] = [];
  private get T() { return TEME[this.stil === 'macheta' && this.noapte ? 'machetaN' : this.stil]; }
  /** înclinarea camerei: în 2D privim drept de sus */
  private inc(p: number) { return this.plat ? 0 : p; }
  tema(noapte: boolean, stilNou = this.stil) {
    const T = this.T; this.noapte = noapte; this.stil = stilNou; if (this.T === T) return;
    this.topeste(); this.el.style.background = this.T.fond; this.rand++; this.poze = false; this.map.setStyle(deseneaza(this.T, this.baza.meta.zona), { diff: false });
  }
  /** o fotografie a hărții de acum stă deasupra și se stinge când e gata harta nouă */
  private topeste() {
    const c = this.map.getCanvas(); if (linistit() || !c.width || document.hidden) return; const f = document.createElement('canvas'); f.width = c.width; f.height = c.height; f.className = 'fotografie'; f.style.width = c.clientWidth + 'px'; f.style.height = c.clientHeight + 'px';
    try { this.map.redraw(); f.getContext('2d')!.drawImage(c, 0, 0); } catch { return; }
    c.parentElement!.querySelectorAll('.fotografie').forEach(x => x.remove()); c.after(f); let gata = false;
    const pleaca = () => { if (gata) return; gata = true; clearTimeout(t); this.map.off('dragstart', pleaca); this.map.off('zoomstart', pleaca); f.style.opacity = '0'; setTimeout(() => f.remove(), 420); }, t = setTimeout(pleaca, 1600);
    this.map.once('style.load', () => this.map.once('idle', pleaca)); this.map.on('dragstart', pleaca); this.map.on('zoomstart', pleaca);
  }
  /** de sus sau în perspectivă: clădirile se topesc sau cresc la loc cât se înclină camera */
  vedere(plat: boolean) {
    this.plat = plat; plat ? this.map.touchPitch.disable() : this.map.touchPitch.enable(); this.inaltimi(true); const T = this.T;
    this.misca('vedere', plat ? 420 : 560, t => { const k = plat ? 1 - t : t; for (const [id, o] of [['cladiri', T.casaO ?? 1], ['tigla', T.casaO ?? 1], ['repere', 1], ['copaci', 1]] as const) if (this.map.getLayer(id)) this.map.setPaintProperty(id, 'fill-extrusion-opacity', o * k); }, () => this.inaltimi());
    this.map.easeTo({ pitch: this.inc(50), duration: 650, easing: lin });
  }
  /** mișcările desenate de noi, cadru cu cadru; una nouă cu același nume o oprește pe cea veche */
  private an = new Map<string, number>();
  private opreste(n: string) { cancelAnimationFrame(this.an.get(n) ?? 0); this.an.delete(n); }
  private misca(n: string, ms: number, f: (t: number) => void, gata?: () => void) {
    this.opreste(n); if (linistit()) { f(1); gata?.(); return; }
    const t0 = performance.now(), pas = () => { const t = Math.min(1, (performance.now() - t0) / ms); if (t < 1) this.an.set(n, requestAnimationFrame(pas)); else this.an.delete(n); f(t); if (t === 1) gata?.(); }; pas();
  }

  private imagini = new Map<string, ImageBitmap | HTMLImageElement | ImageData>(); private rand = 0;
  private imagine(n: string) {
    const m = this.map; if (m.hasImage(n)) return;
    if (n === 'gol') m.addImage(n, { width: 34, height: 58, data: new Uint8Array(34 * 58 * 4) });
    else if (n === 'cutie') { const c = cutie(); m.addImage(n, c.data, c.opt); }
    else if (n === 'emu') m.addImage(n, emu(), { pixelRatio: 3 });
    else { const i = this.imagini.get(n); if (i) m.addImage(n, i, { pixelRatio: 3 }); }
  }
  /** pune la loc tot ce ține de aplicație, după fiecare schimbare de hartă */
  private async pune() {
    const m = this.map, rand = ++this.rand; this.poze = false;
    this.arataRaza(this.raza, this.izoOn); this.locuriFixe(); this.deseneazaRuta(); this.src('linii', FC(this.lin)); this.inaltimi(); this.puneSalvate(this.sv);
    await Promise.all(['ac-re', 'ac-ma', 'ac-tr', 'ac-fa', 'ac-al', 'ac-vz', 'metrou'].filter(n => !this.imagini.has(n)).map(async n => { this.imagini.set(n, (await m.loadImage(url(`sprite/${n}.png`))).data); }).concat(this.mini ??= this.miniaturi()));
    if (rand !== this.rand) return; // între timp a fost aleasă altă hartă
    for (const n of ['gol', 'cutie', 'emu', ...this.imagini.keys()]) this.imagine(n);
    this.poze = true; this.puneSalvate(this.sv); this.deseneazaAce(); this.obstacol(); this.locuriFixe(); this.liniste();
  }
  /** pozele mici vin toate într-un singur fișier; aici le tăiem */
  private mini?: Promise<void>;
  private async miniaturi() {
    const b = await foaieMini, f = b ? await createImageBitmap(b) : (await this.map.loadImage(url('sprite/mini.webp'))).data, c = document.createElement('canvas'), s = MINI.c, x = (c.width = c.height = s, c.getContext('2d', { willReadFrequently: true })!); let t = performance.now();
    for (const [i, k] of MINI.chei.entries()) {
      if (k.startsWith('c-')) continue; x.clearRect(0, 0, s, s); x.drawImage(f, (i % MINI.col) * s, Math.floor(i / MINI.col) * s, s, s, 0, 0, s, s); this.imagini.set('mini-' + k, x.getImageData(0, 0, s, s));
      if (performance.now() - t > 8) { await new Promise(r => setTimeout(r)); t = performance.now(); } // pe bucăți, ca ecranul să rămână viu
    }
  }
  /** clădirile faimoase, cartierele și semnele de metrou; cele alese ca ținte au acul lor */
  private locuriFixe() {
    const pt = (p: P, properties: Record<string, unknown>): GeoJSON.Feature => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: toLL(p) } }), scos = new Set(this.ace.map(a => a.x.id)), metrou = this.ace.some(a => a.x.mod === 'm');
    this.src('zone', FC(this.baza.zone.map(z => pt(z.p, { n: z.n, k: z.k }))));
    this.src('metrou', FC(metrou ? [] : this.baza.statii.flatMap((x, i) => (x.mod === 'm' ? [pt(x.pts[0], { i, n: x.n })] : []))));
    this.src('repere', FC(this.baza.repere.flatMap((x, i) => (scos.has(x.id) ? [] : [pt(x.loc!, { i, n: x.n, z: x.poza, r: x.rang, m: x.mare })]))));
  }
  private src(id: string, d: GeoJSON.FeatureCollection) { if (!this.poze && ['ace', 'eu', 'repere', 'metrou', 'salvate'].includes(id)) return; (this.map.getSource(id) as ml.GeoJSONSource | undefined)?.setData(d); }

  padding(top: number, bottom: number, right = 0) { this.pad = { top, bottom, left: 0, right }; }
  /** pionul e un element HTML; un simbol invizibil ține numele departe de el */
  private obstacol() { this.src('eu', FC(this.eu ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: toLL(this.eu) } }] : [])); }
  tuEsti(p: P, eticheta = '') { if (!this.eu || dist(this.eu, p) > 4) { this.eu = p; this.obstacol(); } this.eu2 = p; this.con?.setLngLat(toLL(p)); this.tu.setLngLat(toLL(p)); if (!this.tuEl.isConnected) this.tu.addTo(this.map); const t = scurt(eticheta); this.eticheta.hidden = !eticheta; if (this.eticheta.textContent !== t) { this.eticheta.textContent = t; this.eticheta.classList.toggle('st', this.eticheta.offsetWidth > this.map.getContainer().clientWidth / 2 - 88); } } // numele lung stă în stânga, ca să nu intre sub butoane
  /** conul care arată încotro ții telefonul; null = busola e oprită */
  busola(grade: number | null) {
    if (grade === null) { this.con?.remove(); this.con = null; return; }
    if (!this.con) { const e = document.createElement('div'); e.className = 'con'; e.innerHTML = '<svg width="150" height="150" viewBox="0 0 150 150" aria-hidden="true"><defs><radialGradient id="con-g" gradientUnits="userSpaceOnUse" cx="75" cy="75" r="72"><stop offset=".12" stop-color="#1433E6" stop-opacity=".62"/><stop offset="1" stop-color="#1433E6" stop-opacity="0"/></radialGradient></defs><path d="M75 75 41 11a72 72 0 0 1 68 0Z" fill="url(#con-g)"/></svg>'; this.con = new ml.Marker({ element: e, anchor: 'center', pitchAlignment: 'map', rotationAlignment: 'map', subpixelPositioning: true }); }
    if (this.eu) { this.con.setLngLat(toLL(this.eu2 ?? this.eu)); if (!this.con.getElement().isConnected) this.con.addTo(this.map); } this.con.setRotation(grade);
  }
  /** harta se întoarce în direcția telefonului, cu tine la mijloc */
  dupaTelefon(p: P, bearing: number) { if (!this.atins) this.map.jumpTo({ center: toLL(p), bearing, padding: this.pad }); }
  get rotatie() { return this.map.getBearing(); }
  ascundeTu(da: boolean) { this.tuEl.classList.toggle('ascuns', da); }
  /** pionul face un salt mic: când te-am găsit și când ai ajuns */
  sari() { const i = this.tuEl.querySelector('img')!, u = this.tuEl.querySelector('i')!; if (linistit()) return; i.animate([{ transform: 'none' }, { transform: 'translateY(-26px) scale(.97,1.05)', offset: .38, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: 'scale(1.09,.9)', offset: .74 }, { transform: 'translateY(-5px)', offset: .87 }, { transform: 'none' }], { duration: 680, easing: 'cubic-bezier(.2,.7,.4,1)' }); u.animate([{ opacity: 1, transform: 'none' }, { opacity: .45, transform: 'scale(.7)', offset: .38 }, { opacity: 1, transform: 'none', offset: .74 }, { opacity: 1 }], { duration: 680 }); }
  /** contururile pentru fiecare minut (vezi zona.ts) */
  contururi(c: Contururi | null) { this.cont = c; this.arataRaza(this.raza, this.izoOn); }
  arataRaza(r: number, on = true) {
    this.raza = r; this.izoOn = on; if (!this.map.getLayer('izo-margine')) return;
    const pune = () => this.src('izo', FC(this.izoOn && this.cont ? zonaDeMers(this.cont, this.raza, this.baza.meta.zona) : [])), da = on && !!this.cont; if (on) pune(); if (da === this.izoV) return; this.izoV = da;
    this.misca('izo', da ? 620 : 260, t => { const k = da ? t : 1 - t, m = this.map; if (!m.getLayer('izo-margine')) return; m.setPaintProperty('izo-margine', 'line-opacity', .92 * k); m.setPaintProperty('izo-trepte', 'line-opacity', .55 * k); m.setPaintProperty('izo-afara', 'fill-opacity', this.T.afaraO * k); m.setPaintProperty('izo-min', 'text-opacity', k); }, da ? undefined : pune);
  }
  private izoV = false;
  puneAce(a: Ace[]) {
    const s = a.length ? `${a[0].x.id}|${a[0].x.sub}|${a[0].mare}|${a.length > 1}` : ''; this.ace = a; this.deseneazaAce(); this.locuriFixe(); this.liniste();
    if (s !== this.semn) { this.semn = s; if (a.length) this.misca('ace', 560, t => this.cad(t)); }
  }
  private semn = '';
  private cad(t: number) {
    const m = this.map; if (!m.getLayer('ace')) return; const q = Math.min(1, t / .62), y = q < 1 ? -58 * (1 - q * q) : -7 * Math.sin(((t - .62) / .38) * Math.PI), o = Math.min(1, t * 5), e = Math.max(0, Math.min(1, (t - .5) * 2.6));
    m.setPaintProperty('ace', 'icon-translate', [0, y]); m.setPaintProperty('ace', 'icon-opacity', o); m.setPaintProperty('etichete', 'icon-opacity', e); m.setPaintProperty('etichete', 'text-opacity', e);
    m.setPaintProperty('puncte', 'circle-opacity', Math.min(1, t * 2.4)); m.setPaintProperty('puncte', 'circle-stroke-opacity', Math.min(1, t * 2.4));
  }
  /** când harta e plină de puncte, clădirile faimoase rămân, dar fără nume */
  private liniste() { if (this.map.getLayer('repere-poze')) this.map.setPaintProperty('repere-poze', 'text-opacity', this.ace.filter(a => !a.mare).length > 12 ? 0 : 1); }
  private deseneazaAce() {
    const pe = (x: Loc) => x.loc ?? x.pts[0];
    const e = this.ace.filter(a => a.t).map(a => pe(a.x)[0]), x0 = Math.min(...e, this.eu?.[0] ?? e[0]), lat = Math.max(...e, this.eu?.[0] ?? e[0]) - x0;
    const parte = (x: number) => (e.length < 2 || !lat ? 0 : (x - x0) / lat > .58 ? 1 : (x - x0) / lat < .3 ? 0 : 2); // pe ce parte a ecranului e acul
    this.src('ace', FC(this.ace.map(({ x, mare, t }, r) => ({ type: 'Feature', properties: { r, i: r, z: x.mod === 'm' ? 'metrou' : x.poza && x.loc ? 'mini-' + x.poza : 'ac-' + (catOf(x.sub)?.pin ?? 'al'), m: mare, s: 1, c: CULORI[catOf(x.sub)?.pin ?? 'al'], ...(t ? { t: peHarta(t), d: x.poza && x.loc ? 3 : e.length < 2 ? 2 : parte(pe(x)[0]) } : {}) }, geometry: { type: 'Point', coordinates: toLL(pe(x)) } }))));
  }
  liniiMetrou(tab: string | null) {
    this.lin = tab === null ? [] : Object.entries(this.baza.linii).filter(([k]) => !tab || k.slice(0, 2) === tab).map(([k, p]) => line(p, { c: LINII[k.slice(0, 2)], o: tab ? 0 : k === 'M3' ? 5 : 0 }));
    this.src('linii', FC(this.lin));
  }
  puneSalvate(a: Salvat[]) {
    this.sv = a; if (!this.poze) return;
    for (const s of a) { const n = 'sv-' + s.fel + (s.fel === 'alt' ? (s.c % CULSV.length) + initiala(s.n) : ''); if (!this.map.hasImage(n)) this.map.addImage(n, insigna(s.fel, culoare(s), initiala(s.n)), { pixelRatio: 3 }); }
    this.src('salvate', FC(a.map(s => ({ type: 'Feature', properties: { id: s.id, n: s.n, f: s.fel + (s.fel === 'alt' ? (s.c % CULSV.length) + initiala(s.n) : '') }, geometry: { type: 'Point', coordinates: toLL(poz(s)) } }))));
  }
  /** `treptat`: un traseu nou se desenează de la tine spre destinație */
  puneRuta(path: Path | null, along = 0, { k = 'drum', c, alte = [], treptat = false }: { k?: 'drum' | 'pas'; c?: string; alte?: Bucata[]; treptat?: boolean } = {}) {
    this.ruta = path || alte.length ? { path, along, k, c, alte } : null; const s = this.ruta ? [path?.pts, ...alte.map(a => a.pts)].map(p => p && p.length + ':' + p[0] + ':' + p[p.length - 1]).join() : '';
    if (treptat && s !== this.semnR) { this.semnR = s; let u = 0; this.misca('ruta', 950, t => { const n = performance.now(); if (t < 1 && n - u < 30) return; u = n; this.capat = t < 1 ? Math.max(.01, 1 - (1 - t) ** 2.2) : 1; this.deseneazaRuta(); }); return; }
    if (!treptat) { this.opreste('ruta'); this.capat = 1; } this.semnR = s; if (this.capat === 1) this.deseneazaRuta();
  }
  private semnR = ''; private capat = 1;
  private deseneazaRuta() {
    const r = this.ruta; if (!r) return this.src('ruta', FC());
    const col = (c?: string) => (c ? { c: aprins(c, this.T) } : {}), f = r.alte.map(a => line(a.pts.map(toLL), { k: a.k, ...col(a.c) }));
    if (r.path) f.push(line(bucata(r.path, r.along, r.path.len).map(toLL), { k: r.k, ...col(r.c) }));
    if (r.path && r.along > 1) f.unshift(line(bucata(r.path, 0, r.along).map(toLL), { k: 'gata' }));
    this.src('ruta', FC(this.capat < 1 ? this.primii(f, this.capat) : f));
  }
  /** doar prima parte din traseu, cât s-a desenat până acum */
  private primii(f: GeoJSON.Feature[], cat: number) {
    const M = f.map(x => (x.geometry as GeoJSON.LineString).coordinates.map(c => toM(c[0], c[1]))), L = M.map(p => p.reduce((s, q, i) => s + (i ? dist(q, p[i - 1]) : 0), 0)); let r = L.reduce((a, b) => a + b, 0) * cat; const o: GeoJSON.Feature[] = [];
    for (const [i, x] of f.entries()) {
      if (r <= 0) break; if (L[i] <= r) { o.push(x); r -= L[i]; continue; } const p = M[i], q: P[] = [p[0]];
      for (let j = 1; j < p.length; j++) { const d = dist(p[j], p[j - 1]); if (d >= r) { const t = d ? r / d : 0; q.push([p[j - 1][0] + (p[j][0] - p[j - 1][0]) * t, p[j - 1][1] + (p[j][1] - p[j - 1][1]) * t]); break; } q.push(p[j]); r -= d; } r = 0; o.push({ ...x, geometry: { type: 'LineString', coordinates: q.map(toLL) } });
    }
    return o;
  }

  /** încadrează cercul de minute în jurul tău */
  laRaza(p: P, min: number, ms = 700, bearing = 0) {
    const w = this.map.getContainer().clientWidth, h = this.map.getContainer().clientHeight - this.pad.top - this.pad.bottom;
    const z = Math.log2(MPP / ((min * 80 * .7) / (Math.min(w, Math.max(200, h) * (this.plat ? .98 : 1.25)) * .46)));
    this.map.easeTo({ center: toLL(p), zoom: Math.max(12.4, Math.min(16.4, z)), pitch: this.inc(48), bearing, padding: this.pad, duration: ms, easing: lin });
  }
  /** potrivește punctele în fereastra dintre bara de sus și panou */
  incadreaza(ps: P[], { bearing = 0, pitch = 40, max = 16.8, ms = 800, loc = 128 } = {}) {
    pitch = this.inc(pitch);
    const b = (bearing * Math.PI) / 180, c = Math.cos(b), s = Math.sin(b), X = ps.map(p => p[0] * c - p[1] * s), Y = ps.map(p => p[0] * s + p[1] * c);
    const x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), el = this.map.getContainer();
    const w = Math.max(120, el.clientWidth - 140 - this.pad.right), h = Math.max(90, el.clientHeight - this.pad.top - this.pad.bottom - loc);
    const mpp = Math.max((x1 - x0) / w, ((y1 - y0) * Math.cos((pitch * Math.PI) / 180) * 1.12) / h, .01), x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    this.map.easeTo({ center: toLL([x * c + y * s, y * c - x * s]), zoom: Math.max(10.3, Math.min(max, Math.log2(MPP / mpp))), bearing, pitch, padding: this.pad, duration: ms, easing: lin });
  }
  aproapeDe(p: P, zoom = 16.4, pitch = 52, ms = 900) { this.map.easeTo({ center: toLL(p), zoom, pitch: this.inc(pitch), padding: this.pad, duration: ms, easing: lin }); }
  /** de sus, drept: pentru când alegi un punct */
  drept(p: P | null, zoom: number, ms = 700) { this.map.easeTo({ ...(p ? { center: toLL(p) } : {}), zoom, pitch: 0, bearing: 0, padding: this.pad, duration: ms, easing: lin }); }
  /** la începutul drumului camera coboară lin până în spatele tău */
  coboara(p: P, bearing: number, inclinat = 60) { this.zboara = true; this.map.flyTo({ center: toLL(p), bearing, zoom: this.zn, pitch: this.inc(inclinat), padding: this.padMers(), duration: 1500, curve: 1.25, easing: t => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2) }); this.map.once('moveend', () => { this.zboara = false; }); }
  private zboara = false; private ultimU = 0; private dec = [0, 0, 0];
  private padMers() { const liber = this.map.getContainer().clientHeight - this.pad.top - this.pad.bottom; return { ...this.pad, top: this.pad.top + liber * (this.plat ? .2 : .36) }; }
  urmareste(p: P, bearing: number, dt: number, inclinat = 60) {
    if (this.atins || this.zboara) { this.ultimU = 0; return; } const acum = performance.now(), z = this.map.getZoom();
    // după ce ai mutat harta cu mâna, camera se întoarce lin la tine, nu sare
    if (!this.ultimU || acum - this.ultimU > 400) { const c = this.map.getCenter(), m = toM(c.lng, c.lat); this.dec = [m[0] - p[0], m[1] - p[1], ((this.map.getBearing() - bearing + 540) % 360) - 180]; this.pt = this.map.getPitch(); }
    this.ultimU = acum; const k = linistit() ? 0 : Math.exp(-Math.min(dt, 60) / 240); this.dec = this.dec.map(v => v * k); this.pt += (this.inc(inclinat) - this.pt) * (1 - Math.exp(-dt / 220));
    this.map.jumpTo({ center: toLL([p[0] + this.dec[0], p[1] + this.dec[1]]), bearing: bearing + this.dec[2], zoom: z + (this.zn - z) * (1 - Math.exp(-dt / 260)), pitch: this.pt, padding: this.padMers() });
  }
  centru(): P { const c = this.map.unproject([this.map.getContainer().clientWidth / 2, this.pad.top + (this.map.getContainer().clientHeight - this.pad.top - this.pad.bottom) / 2]); return [c.lng, c.lat]; }
  /** În navigare clădirile rămân joase, ca să nu acopere strada pe care mergi. */
  jos(da: boolean) { if (da !== this.joase) { this.joase = da; this.inaltimi(); } }
  private inaltimi(trece = false) {
    const m = this.map; if (!m.getLayer('cladiri')) return; const j = this.joase;
    const h: any = j ? ['min', ['get', 'h'], ['+', 5, ['*', ['get', 'h'], .07]]] : ['get', 'h'];
    m.setPaintProperty('cladiri', 'fill-extrusion-height', h); m.setPaintProperty('tigla', 'fill-extrusion-base', h); m.setPaintProperty('tigla', 'fill-extrusion-height', ['+', h, .9]);
    m.setPaintProperty('copaci', 'fill-extrusion-height', j ? ['*', ['get', 'h'], .7] as any : ['get', 'h']);
    m.setPaintProperty('umbre', 'fill-opacity', this.T.umbraO * (j ? .4 : 1)); m.setPaintProperty('ruta-peste', 'line-opacity', j ? .6 : .3);
    const sus = !this.plat || trece; // cât se schimbă vederea, se văd amândouă
    for (const [id, da] of [['cladiri', sus], ['tigla', sus], ['repere', sus], ['copaci', sus], ['umbre', !this.plat], ['plat', this.plat || trece], ['repere-plat', this.plat || trece]] as const) m.setLayoutProperty(id, 'visibility', da ? 'visible' : 'none');
  }
}
export { punct };
