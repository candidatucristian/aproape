// Încărcarea datelor și modelul locurilor.
import { Semne } from './semne';
import { Graf, PAS, dist, minute, type Field, type P, type Path, type Snap } from './graf';
import { contururi, type Contururi } from './zona';
import { Auto } from './masina';
import { Transport, type LiniiBrut } from './transport';

export type Mod = 'm' | 't' | 'b' | 'o' | 'g';
export interface Loc {
  id: string; fel: 'loc' | 'statie' | 'strada'; n: string; sub: string; tag: string; a: string; tel: string; web: string;
  pts: P[]; linii: string[]; mod?: Mod;
  /** metri de mers din locul unde ești (Infinity = prea departe) */
  d: number;
  snaps?: Snap[];
  /** stațiile cu același nume, adunate într-un singur rând la căutare: „Autobuz și troleibuz” */
  felul?: string;
  /** locurile faimoase: unde stă pe hartă, poza mică, o propoziție, cât de cunoscut e */
  loc?: P; poza?: string; text?: string; rang?: number; mare?: number;
}
export interface Sub { id: string; n: string; tabs?: [string, string][] }
export interface Cat { id: string; n: string; icon: string; pin: string; subs: Sub[] }

export const CATS: Cat[] = [
  { id: 'rest', n: 'Restaurante', icon: 'fork-knife', pin: 're', subs: [
    { id: 're', n: 'Restaurante locale', tabs: [['', 'Toate'], ['ro', 'Românesc'], ['pi', 'Italian'], ['as', 'Asiatic'], ['ar', 'Oriental'], ['ve', 'Vegetarian']] },
    { id: 'ff', n: 'Fast-food' }, { id: 'ca', n: 'Cafenele' }, { id: 'pa', n: 'Patiserii și dulciuri' }, { id: 'ba', n: 'Baruri' }] },
  { id: 'mag', n: 'Magazine', icon: 'basket', pin: 'ma', subs: [
    { id: 'su', n: 'Supermarketuri', tabs: [['', 'Toate'], ...['Carrefour', 'Mega Image', 'Auchan', 'Lidl', 'Kaufland', 'Profi', 'Penny'].map(x => [x, x] as [string, string])] },
    { id: 'mi', n: 'Magazine de cartier' }, { id: 'ma', n: 'Mall-uri' }] },
  { id: 'tra', n: 'Transport', icon: 'train-simple', pin: 'tr', subs: [
    { id: 'm', n: 'Metrou', tabs: [['', 'Toate'], ...['M1', 'M2', 'M3', 'M4', 'M5'].map(x => [x, x] as [string, string])] },
    { id: 't', n: 'Tramvai' }, { id: 'b', n: 'Autobuz' }, { id: 'o', n: 'Troleibuz' }, { id: 'g', n: 'Tren' }] },
  { id: 'far', n: 'Farmacii', icon: 'first-aid', pin: 'fa', subs: [{ id: 'fa', n: 'Farmacii' }] },
  { id: 'vaz', n: 'De văzut', icon: 'bank', pin: 'vz', subs: [
    { id: 'mo', n: 'Monumente și clădiri' }, { id: 'mz', n: 'Muzee' }, { id: 'bi', n: 'Biserici' }, { id: 'pr', n: 'Parcuri' }] },
  { id: 'ban', n: 'Bănci', icon: 'bank', pin: 'al', subs: [{ id: 'bn', n: 'Bănci' }] },
  { id: 'ben', n: 'Benzinării', icon: 'gas-pump', pin: 'al', subs: [{ id: 'be', n: 'Benzinării' }] },
];
export { minute };
export const catOf = (sub: string) => CATS.find(c => c.subs.some(s => s.id === sub));
export const subOf = (id: string) => CATS.flatMap(c => c.subs).find(s => s.id === id)!;
export const FEL: Record<string, string> = { re: 'Restaurant', ff: 'Fast-food', ca: 'Cafenea', pa: 'Patiserie', ba: 'Bar', su: 'Supermarket', mi: 'Magazin', ma: 'Mall', fa: 'Farmacie', bn: 'Bancă', be: 'Benzinărie', mo: 'Loc cunoscut', mz: 'Muzeu', bi: 'Biserică', pr: 'Parc', m: 'Metrou', t: 'Tramvai', b: 'Autobuz', o: 'Troleibuz', g: 'Tren' };

/** Pagina de probă: fără GPS și fără fișiere arhivate, pentru că locul unde stă nu le permite. */
export const DEMO = import.meta.env.VITE_DEMO === '1';
const base = import.meta.env.BASE_URL;
/** În versiunea publicată folderele au în nume o amprentă a conținutului (vezi vite.config.ts):
    după o actualizare, codul nou nu mai poate nimeri peste fișiere vechi păstrate în telefon. */
declare const __DOSARE__: Record<string, string>;
const DOSARE = typeof __DOSARE__ === 'undefined' ? {} as Record<string, string> : __DOSARE__;
export const cale = (p: string) => { const i = p.indexOf('/'), d = p.slice(0, i); return base + (DOSARE[d] ?? d) + p.slice(i); };
export const url = (p: string) => new URL(cale(p), location.href).href;
/** Doar pentru pagina de probă: datele binare stau în JSON, mai multe la un loc (vezi tools/proba.mjs). */
const pachete = new Map<string, Promise<Record<string, string>>>();
async function impachetat(u: string): Promise<ArrayBuffer> {
  const t = u.match(/harta\/(\d+)\/(\d+)\/(\d+)\.gz$/), k = t ? t.slice(1).join('/') : 'graf', f = t ? `harta/${t[1]}-${Math.floor(+t[2] / 3)}-${Math.floor(+t[3] / 3)}.json` : 'data/graf.json';
  if (!pachete.has(f)) { const p = json<Record<string, string>>(url(f)); p.catch(() => pachete.delete(f)); pachete.set(f, p); }
  const s = atob((await pachete.get(f)!)[k]), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
}
/** Fișierele mari sunt arhivate; unele servere le dezarhivează singure, altele nu. */
export async function gz(u: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  if (DEMO) return impachetat(u);
  const r = await fetch(u, { signal }); if (!r.ok) throw new Error(`${r.status} ${u}`);
  const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, 2);
  if (h[0] !== 0x1f || h[1] !== 0x8b) return b;
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
const json = async <T,>(u: string): Promise<T> => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); };

export interface Meta { zona: [number, number, number, number]; sursa: string }
export interface Repere { locuri: { k: string; n: string; c: string; r: number; t: string; p: P; i: P[]; h?: number; m?: number; z?: string | null }[]; zone: { p: P; n: string; k: number }[] }
export const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/ +/g, ' ').trim();

/** până unde se calculează minutele de la început (metri); restul orașului, doar la cerere */
const APROAPE = 4200, MAI_DEPARTE = 24;

/** cum scrie lumea pe telefon → cum e scris în date */
const TIP: Record<string, string> = { str: 'strada', bd: 'bulevardul', bdul: 'bulevardul', blvd: 'bulevardul', bulevard: 'bulevardul', sos: 'soseaua', al: 'aleea', spl: 'splaiul', intr: 'intrarea', pta: 'piata' };
/** aceeași denumire în locuri diferite din oraș: o desfacem în bucăți legate între ele */
function bucati(pts: P[], C = 500): P[][] {
  const cel = new Map<string, P[]>(); for (const p of pts) { const k = Math.floor(p[0] / C) + ',' + Math.floor(p[1] / C), a = cel.get(k); if (a) a.push(p); else cel.set(k, [p]); }
  if (cel.size === 1) return [pts];
  const out: P[][] = [];
  while (cel.size) {
    const st = [cel.keys().next().value!], g: P[] = [];
    while (st.length) { const k = st.pop()!, a = cel.get(k); if (!a) continue; cel.delete(k); g.push(...a); const [i, j] = k.split(',').map(Number); for (let x = i - 1; x <= i + 1; x++) for (let y = j - 1; y <= j + 1; y++) if (cel.has(x + ',' + y)) st.push(x + ',' + y); }
    out.push(g);
  }
  return out;
}

export class Baza {
  locuri: Loc[] = []; statii: Loc[] = []; repere: Loc[] = []; zone: Repere['zone'] = []; linii: Record<string, P[]> = {};
  field: Field | null = null;
  /** pornind de aici, până la capătul orașului; se calculează doar când e nevoie */
  private departe: Field | null = null;
  /** drumul cu mașina și liniile de transport se încarcă după ce apare harta */
  auto: Auto | null = null; tr: Transport | null = null;
  private peFel = new Map<string, Loc[]>(); private gata = new Set<string>();
  constructor(public graf: Graf, public strazi: string[], public meta: Meta, L: Record<'n' | 'c' | 't' | 'a', string[]> & Record<'x' | 'y', number[]>, S: { statii: { m: Mod; n: string; l: string[]; pts: P[] }[]; linii: Record<string, P[]> }, V: Repere = { locuri: [], zone: [] }, public numere: Record<string, number[]> = {}) {
    this.locuri = L.n.map((n, i) => ({ id: 'l' + i, fel: 'loc', n, sub: L.c[i], tag: L.t[i], a: L.a[i], tel: '', web: '', pts: [[L.x[i], L.y[i]]], linii: [], d: Infinity }));
    this.statii = S.statii.map((s, i) => ({ id: 's' + i, fel: 'statie', n: s.n, sub: s.m, tag: s.l.join(' '), a: '', tel: '', web: '', pts: s.pts, linii: s.l, mod: s.m, d: Infinity }));
    this.linii = S.linii; this.zone = V.zone;
    this.repere = V.locuri.map(v => ({ id: 'v' + v.k, fel: 'loc', n: v.n, sub: v.c, tag: '', a: '', tel: '', web: '', pts: v.i, loc: v.p, poza: v.z ?? v.k, text: v.t, rang: v.r, mare: v.m ?? 0, linii: [], d: Infinity }));
    for (const x of [...this.locuri, ...this.statii, ...this.repere]) if (x.sub) { const a = this.peFel.get(x.sub); if (a) a.push(x); else this.peFel.set(x.sub, [x]); }
  }
  private _semne: Semne | null = null;
  /** reperele de pe drum; se așază o singură dată, când e nevoie */
  get semne(): Semne { return (this._semne ??= new Semne(this.locuri, this.statii, this.repere)); }
  /** telefoanele și site-urile vin separat, după ce apare ecranul: nu e nevoie de ele la pornire */
  async detalii(): Promise<void> { if (DEMO) return; const d = await json<{ p: string[]; w: string[] }>(url('data/detalii.json')); this.locuri.forEach((x, i) => { x.tel = d.p[i] ?? ''; x.web = d.w[i] ?? ''; }); }
  async moduri(): Promise<void> {
    if (DEMO) return;
    await Promise.all([gz(url('data/auto.bin.gz')).then(b => { this.auto = new Auto(b); }), json<LiniiBrut>(url('data/linii.json')).then(b => { this.tr = new Transport(b, this.graf); })]);
  }
  static async load(pas: (f: number) => void): Promise<Baza> {
    let k = 0; const t = <T,>(p: Promise<T>) => p.then(x => { pas(++k / 7); return x; });
    const [g, s, m, l, st, v, nr] = await Promise.all([t(gz(url('data/graf.bin.gz'))), t(json<string[]>(url('data/strazi.json'))), t(json<Meta>(url('data/meta.json'))), t(json<any>(url('data/locuri.json'))), t(json<any>(url('data/statii.json'))), t(json<Repere>(url('data/repere.json'))), t(json<Record<string, number[]>>(url('data/numere.json')))]);
    return new Baza(new Graf(g), s, m, l, st, v, nr);
  }
  snaps(x: Loc): Snap[] {
    return (x.snaps ??= x.pts.flatMap(p => { const r = x.mod === 'm' || x.mod === 'g' ? this.graf.around(p, 35) : []; if (r.length) return r; const s = this.graf.snap(p); return s ? [s] : []; }));
  }
  inZona([lon, lat]: [number, number]) { const [w, s, e, n] = this.meta.zona; return lon > w && lon < e && lat > s && lat < n; }

  /** Calculează minutele până la tot ce avem în liste. */
  porneste(p: P): boolean {
    const f = this.graf.field(p, APROAPE); if (!f) return false;
    this.field = f; this.departe = null; this.gata.clear();
    return true;
  }
  /** câmpul de distanțe care ajunge sigur până la x: cel mic, din jurul tău, sau cel cu tot orașul */
  private pana(x: Loc): Field | null {
    const f = this.field; if (!f) return null;
    let e = Infinity; for (const p of x.pts) e = Math.min(e, dist(p, f.from));
    if (e < f.lim && this.scurt(f, x) <= f.lim) return f;
    return (this.departe ??= this.graf.field(f.from));
  }
  private scurt(f: Field, x: Loc) { let d = Infinity; for (const s of this.snaps(x)) { const r = this.graf.reach(f, s); if (r < d) d = r; } return d; }
  masoara(x: Loc): number { const f = this.pana(x); return (x.d = f ? this.scurt(f, x) : Infinity); }
  traseu(x: Loc): Path | null { const f = this.pana(x); return f && this.traseuDin(f, x); }
  private altul: Field | null = null;
  /** câmpul cu tot orașul, pornind dintr-un punct ales, fără să mute locul în care ești */
  campDin(p: P): Field | null {
    if (this.field && dist(this.field.from, p) < 1) return (this.departe ??= this.graf.field(p));
    if (!this.altul || dist(this.altul.from, p) >= 1) this.altul = this.graf.field(p); return this.altul;
  }
  traseuDin(f: Field, x: Loc): Path | null {
    let b: Snap | null = null, d = Infinity;
    for (const s of this.snaps(x)) { const r = this.graf.reach(f, s); if (r < d) { d = r; b = s; } }
    if (!b) return null;
    const to = b.off ? x.pts.reduce((a, p) => (dist(p, b!.p) < dist(a, b!.p) ? p : a)) : b.p;
    return this.graf.path(f, b, to);
  }
  /** Măsoară locurile de un fel, de la cele mai apropiate, până când știm sigur ce e în 20 de minute și ce urmează după. */
  private masoaraFel(sub: string, tab: string, bun: (x: Loc) => boolean): Loc[] {
    const f = this.field; if (!f) return [];
    const src = this.peFel.get(sub) ?? [], cheie = sub + '|' + tab, toate = catOf(sub)?.id === 'vaz';
    if (!this.gata.has(cheie)) {
      let destule = false; const e = src.filter(bun).map(x => { let d = Infinity; for (const p of x.pts) d = Math.min(d, dist(p, f.from)); return { x, d: d * .9 }; }).sort((a, b) => a.d - b.d), ok: number[] = [];
      for (const { x, d } of e) {
        // pe jos nu poate fi mai puțin decât în linie dreaptă: când avem destule mai aproape de atât, ne oprim
        destule ||= !toate && d > 20.5 * PAS + 40 && ok.filter(v => v <= d).length >= MAI_DEPARTE;
        if (destule) { x.d = Infinity; continue; }
        ok.push(this.masoara(x));
      }
      this.gata.add(cheie);
    }
    return src;
  }
  /** Pentru ecranul de pornire: doar ce e în 20 de minute sau, dacă nu e nimic, cel mai apropiat. Nu măsoară tot orașul. */
  imprejur(sub: string): Loc[] {
    const f = this.field; if (!f) return []; const lim = 20.5 * PAS + 40, ok: Loc[] = []; let min = Infinity;
    const e = (this.peFel.get(sub) ?? []).map(x => { let d = Infinity; for (const p of x.pts) d = Math.min(d, dist(p, f.from)); return { x, d: d * .9 }; }).sort((a, b) => a.d - b.d);
    for (const { x, d } of e) { if (d > lim && min <= d) break; const m = this.masoara(x); if (!isFinite(m)) continue; ok.push(x); if (m < min) min = m; }
    return ok.sort((a, b) => a.d - b.d);
  }
  lista(sub: string, tab = ''): Loc[] {
    const bun = (x: Loc) => !tab || (sub === 'm' ? x.linii.includes(tab) : sub === 'su' ? x.tag === tab : x.tag.includes(tab));
    return [...this.masoaraFel(sub, tab, bun)].filter(x => isFinite(x.d) && bun(x)).sort((a, b) => a.d - b.d);
  }
  aproape(x: Loc): Loc[] {
    if (!x.a) return [];
    const nr = (s: string) => { const w = plain(s).replace(/^(str|bd|sos|calea|piata|splaiul|aleea) /, '').split(' '), i = w.findIndex(q => /^\d/.test(q)); return i > 0 ? w[i - 1] + ' ' + w[i] : ''; };
    const k = nr(x.a); if (!k) return [];
    return this.locuri.filter(y => y !== x && y.sub && y.n !== x.n && dist(y.pts[0], x.pts[0]) < 160 && nr(y.a) === k).sort((a, b) => dist(a.pts[0], x.pts[0]) - dist(b.pts[0], x.pts[0])).slice(0, 4);
  }
  strada(p: P): string { const g = this.graf, s = g.snap(p, 80); if (!s) return ''; if (g.name[s.e]) return this.strazi[g.name[s.e]]; let b = '', w = 60; for (const q of g.around(p, 60)) if (g.name[q.e]) { const d = dist(q.p, p); if (d < w) { w = d; b = this.strazi[g.name[q.e]]; } } return b; }

  /** cartierul sau orășelul cel mai apropiat, ca să deosebești două străzi cu același nume */
  cartier(p: P): string { let b = '', w = 2600; for (const z of this.zone) if (z.k === 1) { const d = dist(z.p, p); if (d < w) { w = d; b = z.n; } } return b; }
  /** un loc oarecare: un punct apăsat pe hartă, o adresă, un loc salvat */
  punct(id: string, p: P, n = this.strada(p) || 'Punct pe hartă', text = ''): Loc { return { id, fel: 'strada', n, sub: '', tag: '', a: '', tel: '', web: '', pts: [p], linii: [], d: Infinity, ...(text ? { text } : {}) }; }

  private index: { k: string; x: Loc }[] | null = null; private indexStr: { k: string; i: number; x: Loc; toate: P[] }[] = [];
  private lucru: Generator<void, void> | null = null;
  /** lista de nume pentru căutare; se face pe bucăți, în fundal, iar dacă scrii înainte să fie gata, se termină pe loc */
  private faIndex() { const g = (this.lucru ??= this.pasiIndex()); while (!g.next().done); return this.index!; }
  async pregateste(): Promise<void> { const g = (this.lucru ??= this.pasiIndex()); for (let gata = false; !gata;) { const t = performance.now(); while (performance.now() - t < 5 && !(gata = !!g.next().done)); await new Promise(r => setTimeout(r, 12)); } }
  private *pasiIndex(): Generator<void, void> {
    const st = new Set(this.statii.map(x => plain(x.n)));
    // același loc apare și în datele generale, cu alt nume: rămâne cel cu poză
    const numeVz = new Set(this.repere.map(v => plain(v.n))), vz = this.repere.map(v => ({ p: v.loc!, w: plain(v.n).split(' ').filter(t => t.length > 4) })), dublu = (x: Loc) => vz.some(v => dist(v.p, x.pts[0]) < 220 && v.w.length > 0 && (w => v.w.every(t => w.includes(t.slice(0, 5))))(plain(x.n)));
    const index: { k: string; x: Loc }[] = [...this.statii, ...this.repere].map(x => ({ k: plain(x.n) + ' ' + plain(x.a), x })); let i0 = 0;
    for (const x of this.locuri) { if (++i0 % 100 === 0) yield; const n = plain(x.n); if (x.sub ? !numeVz.has(n) : !st.has(n) && !dublu(x)) index.push({ k: n + ' ' + plain(x.a), x }); }
    const g = this.graf, at = new Map<number, P[]>();
    for (let e = 0; e < g.m; e++) { if (e % 1500 === 0) yield; if (!g.name[e]) continue; const a = at.get(g.name[e]), p = g.geom(e), q = p[p.length >> 1]; if (a) a.push(q); else at.set(g.name[e], [q]); }
    const str: typeof this.indexStr = []; for (const [i, pts] of at) for (const [c, q] of bucati(pts).entries()) {
      if (str.length % 25 === 0) yield;
      const z = this.cartier(q[q.length >> 1]), x: Loc = { id: `r${i}.${c}`, fel: 'strada', n: this.strazi[i], sub: '', tag: '', a: '', tel: '', web: '', text: z ? 'Stradă, ' + z : 'Stradă', pts: q, linii: [], d: Infinity }, k = plain(this.strazi[i]);
      index.push({ k, x }); str.push({ k, i, x, toate: q });
    }
    this.index = index; this.indexStr = str;
  }
  /** „Popa Nan 45”: numărul exact dacă îl știm, altfel locul dintre numerele vecine */
  private adresa(s: { i: number; x: Loc; toate: P[] }, nr: number): Loc | null {
    const v = this.numere[s.i]; if (!v) return null;
    const a: { nr: number; p: P }[] = []; for (let i = 0; i < v.length; i += 3) { const p: P = [v[i + 1], v[i + 2]]; if (s.toate.some(q => dist(p, q) < 300)) a.push({ nr: v[i], p }); }
    const o = this.field?.from, egal = a.filter(x => x.nr === nr).sort((x, y) => (o ? dist(x.p, o) - dist(y.p, o) : 0))[0], z = this.cartier(s.toate[s.toate.length >> 1]), fa = (p: P, t: string) => ({ ...this.punct(`a${s.i}.${nr}.${s.x.id}`, p, `${this.strazi[s.i]} ${nr}`, t) });
    if (egal) return fa(egal.p, z ? 'Adresă, ' + z : 'Adresă');
    const par = a.filter(x => (x.nr - nr) % 2 === 0), jos = par.filter(x => x.nr < nr).sort((x, y) => y.nr - x.nr)[0], sus = par.filter(x => x.nr > nr).sort((x, y) => x.nr - y.nr)[0];
    if (jos && sus && sus.nr - jos.nr <= 40 && dist(jos.p, sus.p) < 900) { const t = (nr - jos.nr) / (sus.nr - jos.nr); return fa([jos.p[0] + (sus.p[0] - jos.p[0]) * t, jos.p[1] + (sus.p[1] - jos.p[1]) * t], `Aproximativ, între numerele ${jos.nr} și ${sus.nr}`); }
    const b = a.filter(x => Math.abs(x.nr - nr) <= 10).sort((x, y) => Math.abs(x.nr - nr) - Math.abs(y.nr - nr))[0];
    return b ? fa(b.p, `Aproximativ, lângă numărul ${b.nr}`) : null;
  }
  cauta(q: string): Loc[] {
    const index = this.index ?? this.faIndex();
    const w = plain(q).split(' ').filter(x => x && x !== 'nr' && x !== 'numarul').map(x => TIP[x] ?? x); if (!w.length) return [];
    const o = this.field?.from ?? [0, 0] as P, r: { s: number; x: Loc }[] = [], linie = (x: Loc) => { let d = Infinity; for (const p of x.pts) d = Math.min(d, dist(p, o)); return d; };
    const scor = (k: string, w: string[]) => { let s = 0; for (const t of w) { const i = (' ' + k).indexOf(' ' + t); if (i < 0) return -1; s += i === 0 ? 0 : 1 + Math.min(i, 30) / 10; } return s; };
    for (const { k, x } of index) {
      const s = scor(k, w); if (s < 0) continue;
      r.push({ s: s * 900 + linie(x) * .6 - (x.mod === 'm' || x.mod === 'g' ? 1100 : x.fel === 'statie' ? 700 : x.poza ? 1000 : x.fel === 'strada' ? 300 : x.sub ? 300 : 0), x });
    }
    const nr = w.length > 1 ? w[w.length - 1].match(/^(\d{1,3})[a-z]?$/) : null;
    if (nr && +nr[1]) {
      const ww = w.slice(0, -1), str = this.indexStr.map(s => ({ s, v: scor(s.k, ww) })).filter(x => x.v >= 0).sort((a, b) => a.v * 900 + linie(a.s.x) * .6 - b.v * 900 - linie(b.s.x) * .6).slice(0, 6);
      const ad = str.map(({ s }) => this.adresa(s, +nr[1])); ad.forEach((x, i) => { if (x) r.push({ s: -9000 + i, x }); });
      if (!ad.some(x => x)) str.forEach(({ s }, i) => r.push({ s: -4000 + i, x: { ...s.x, text: `Nu am numărul ${nr[1]}. ${s.x.text}` } }));
    }
    // dintr-o stradă lungă luăm punctul cel mai apropiat de tine
    const out = this.aduna(r.sort((a, b) => a.s - b.s).slice(0, 44).map(q => q.x)).slice(0, 30).map(x => (x.fel === 'strada' && x.pts.length > 1 ? { ...x, pts: [x.pts.reduce((a, p) => (dist(p, o) < dist(a, o) ? p : a))], snaps: undefined } : x));
    for (const x of out) this.masoara(x);
    return out;
  }
  /** aceeași stație de autobuz, troleibuz și tramvai apare o singură dată, cu toate liniile */
  private aduna(a: Loc[]): Loc[] {
    const o: Loc[] = [], g = new Map<string, number[]>(); for (const x of a) {
      if (x.mod !== 't' && x.mod !== 'b' && x.mod !== 'o') { o.push(x); continue; }
      const k = plain(x.n), i = (g.get(k) ?? []).find(i => o[i].pts.some(p => x.pts.some(q => dist(p, q) < 160)));
      if (i === undefined) { g.set(k, [...(g.get(k) ?? []), o.length]); o.push(x); continue; }
      const y = o[i], f = [...new Set([...(y.felul ?? FEL[y.mod!]).toLowerCase().split(/, | și /), FEL[x.mod].toLowerCase()])], t = f.length > 1 ? f.slice(0, -1).join(', ') + ' și ' + f[f.length - 1] : f[0];
      o[i] = { ...y, id: y.id + '+' + x.id, felul: t[0].toUpperCase() + t.slice(1), pts: [...y.pts, ...x.pts], linii: [...new Set([...y.linii, ...x.linii])], snaps: undefined };
    }
    return o;
  }
  /** contururile zonei în care ajungi pe jos, pentru fiecare minut de la 1 la 20 */
  contururi(max = 20): Contururi | null { return this.field ? contururi(this.graf, this.field, max) : null; }
}
