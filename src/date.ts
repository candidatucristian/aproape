// Încărcarea datelor și modelul locurilor.
import { Graf, dist, type Field, type P, type Path, type Snap } from './graf';
import { contururi } from './zona';

export type Mod = 'm' | 't' | 'b' | 'o' | 'g';
export interface Loc {
  id: string; fel: 'loc' | 'statie' | 'strada'; n: string; sub: string; tag: string; a: string; tel: string; web: string;
  pts: P[]; linii: string[]; mod?: Mod;
  /** metri de mers din locul unde ești (Infinity = prea departe) */
  d: number;
  snaps?: Snap[];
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
export const catOf = (sub: string) => CATS.find(c => c.subs.some(s => s.id === sub));
export const subOf = (id: string) => CATS.flatMap(c => c.subs).find(s => s.id === id)!;
export const FEL: Record<string, string> = { re: 'Restaurant', ff: 'Fast-food', ca: 'Cafenea', pa: 'Patiserie', ba: 'Bar', su: 'Supermarket', mi: 'Magazin', ma: 'Mall', fa: 'Farmacie', bn: 'Bancă', be: 'Benzinărie', mo: 'Loc cunoscut', mz: 'Muzeu', bi: 'Biserică', pr: 'Parc', m: 'Metrou', t: 'Tramvai', b: 'Autobuz', o: 'Troleibuz', g: 'Tren' };

/** Pagina de probă: fără GPS și fără fișiere arhivate, pentru că locul unde stă nu le permite. */
export const DEMO = import.meta.env.VITE_DEMO === '1';
const base = import.meta.env.BASE_URL;
export const url = (p: string) => new URL(base + p, location.href).href;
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

export class Baza {
  locuri: Loc[] = []; statii: Loc[] = []; repere: Loc[] = []; zone: Repere['zone'] = []; linii: Record<string, P[]> = {};
  field: Field | null = null;
  constructor(public graf: Graf, public strazi: string[], public meta: Meta, L: Record<'n' | 'c' | 't' | 'a' | 'p' | 'w', string[]> & Record<'x' | 'y', number[]>, S: { statii: { m: Mod; n: string; l: string[]; pts: P[] }[]; linii: Record<string, P[]> }, V: Repere = { locuri: [], zone: [] }) {
    this.locuri = L.n.map((n, i) => ({ id: 'l' + i, fel: 'loc', n, sub: L.c[i], tag: L.t[i], a: L.a[i], tel: L.p[i], web: L.w[i], pts: [[L.x[i], L.y[i]]], linii: [], d: Infinity }));
    this.statii = S.statii.map((s, i) => ({ id: 's' + i, fel: 'statie', n: s.n, sub: s.m, tag: s.l.join(' '), a: '', tel: '', web: '', pts: s.pts, linii: s.l, mod: s.m, d: Infinity }));
    this.linii = S.linii; this.zone = V.zone;
    this.repere = V.locuri.map(v => ({ id: 'v' + v.k, fel: 'loc', n: v.n, sub: v.c, tag: '', a: '', tel: '', web: '', pts: v.i, loc: v.p, poza: v.z ?? v.k, text: v.t, rang: v.r, mare: v.m ?? 0, linii: [], d: Infinity }));
  }
  static async load(pas: (f: number) => void): Promise<Baza> {
    let k = 0; const t = <T,>(p: Promise<T>) => p.then(x => { pas(++k / 6); return x; });
    const [g, s, m, l, st, v] = await Promise.all([t(gz(url('data/graf.bin.gz'))), t(json<string[]>(url('data/strazi.json'))), t(json<Meta>(url('data/meta.json'))), t(json<any>(url('data/locuri.json'))), t(json<any>(url('data/statii.json'))), t(json<Repere>(url('data/repere.json')))]);
    return new Baza(new Graf(g), s, m, l, st, v);
  }
  snaps(x: Loc): Snap[] {
    return (x.snaps ??= x.pts.flatMap(p => { const r = x.mod === 'm' || x.mod === 'g' ? this.graf.around(p, 35) : []; if (r.length) return r; const s = this.graf.snap(p); return s ? [s] : []; }));
  }
  inZona([lon, lat]: [number, number]) { const [w, s, e, n] = this.meta.zona; return lon > w && lon < e && lat > s && lat < n; }

  /** Calculează minutele până la tot ce avem în liste. */
  porneste(p: P): boolean {
    const f = this.graf.field(p); if (!f) return false;
    this.field = f;
    for (const x of this.locuri) if (x.sub) this.masoara(x);
    for (const x of this.statii) this.masoara(x);
    for (const x of this.repere) this.masoara(x);
    return true;
  }
  masoara(x: Loc): number {
    if (!this.field) return (x.d = Infinity);
    let d = Infinity; for (const s of this.snaps(x)) { const r = this.graf.reach(this.field, s); if (r < d) d = r; }
    return (x.d = d);
  }
  traseu(x: Loc): Path | null {
    if (!this.field) return null;
    let b: Snap | null = null, d = Infinity;
    for (const s of this.snaps(x)) { const r = this.graf.reach(this.field, s); if (r < d) { d = r; b = s; } }
    if (!b) return null;
    const to = b.off ? x.pts.reduce((a, p) => (dist(p, b!.p) < dist(a, b!.p) ? p : a)) : b.p;
    return this.graf.path(this.field, b, to);
  }
  lista(sub: string, tab = ''): Loc[] {
    const src = sub.length === 1 ? this.statii : catOf(sub)?.id === 'vaz' ? this.repere : this.locuri;
    return src.filter(x => x.sub === sub && isFinite(x.d) && (!tab || (sub === 'm' ? x.linii.includes(tab) : sub === 'su' ? x.tag === tab : x.tag.includes(tab)))).sort((a, b) => a.d - b.d);
  }
  aproape(x: Loc): Loc[] {
    if (!x.a) return [];
    const nr = (s: string) => { const w = plain(s).replace(/^(str|bd|sos|calea|piata|splaiul|aleea) /, '').split(' '), i = w.findIndex(q => /^\d/.test(q)); return i > 0 ? w[i - 1] + ' ' + w[i] : ''; };
    const k = nr(x.a); if (!k) return [];
    return this.locuri.filter(y => y !== x && y.sub && y.n !== x.n && dist(y.pts[0], x.pts[0]) < 160 && nr(y.a) === k).sort((a, b) => dist(a.pts[0], x.pts[0]) - dist(b.pts[0], x.pts[0])).slice(0, 4);
  }
  strada(p: P): string { const g = this.graf, s = g.snap(p, 80); if (!s) return ''; if (g.name[s.e]) return this.strazi[g.name[s.e]]; let b = '', w = 60; for (const q of g.around(p, 60)) if (g.name[q.e]) { const d = dist(q.p, p); if (d < w) { w = d; b = this.strazi[g.name[q.e]]; } } return b; }

  private index: { k: string; x: Loc }[] | null = null;
  cauta(q: string): Loc[] {
    if (!this.index) {
      const st = new Set(this.statii.map(x => plain(x.n)));
      // același loc apare și în datele generale, cu alt nume: rămâne cel cu poză
      const numeVz = new Set(this.repere.map(v => plain(v.n))), vz = this.repere.map(v => ({ p: v.loc!, w: plain(v.n).split(' ').filter(t => t.length > 4) })), dublu = (x: Loc) => { const w = plain(x.n); return vz.some(v => dist(v.p, x.pts[0]) < 220 && v.w.length > 0 && v.w.every(t => w.includes(t.slice(0, 5)))); };
      this.index = [...this.statii, ...this.repere, ...this.locuri.filter(x => (x.sub ? !numeVz.has(plain(x.n)) : !st.has(plain(x.n)) && !dublu(x)))].map(x => ({ k: plain(x.n) + ' ' + plain(x.a), x }));
      const g = this.graf, at = new Map<number, P[]>();
      for (let e = 0; e < g.m; e++) if (g.name[e]) { const a = at.get(g.name[e]); const p = g.geom(e); (a ?? (at.set(g.name[e], []), at.get(g.name[e])!)).push(p[p.length >> 1]); }
      for (const [i, pts] of at) this.index.push({ k: plain(this.strazi[i]), x: { id: 'r' + i, fel: 'strada', n: this.strazi[i], sub: '', tag: '', a: '', tel: '', web: '', pts, linii: [], d: Infinity } });
    }
    const w = plain(q).split(' ').filter(Boolean); if (!w.length) return [];
    const o = this.field?.from ?? [0, 0] as P, r: { s: number; x: Loc }[] = [];
    for (const { k, x } of this.index) {
      let s = 0, ok = true;
      for (const t of w) { const i = (' ' + k).indexOf(' ' + t); if (i < 0) { ok = false; break; } s += i === 0 ? 0 : 1 + Math.min(i, 30) / 10; }
      if (!ok) continue;
      let d = Infinity; for (const p of x.pts) d = Math.min(d, dist(p, o));
      r.push({ s: s * 900 + d - (x.mod === 'm' || x.mod === 'g' ? 1100 : x.fel === 'statie' ? 700 : x.poza ? 1000 : x.fel === 'strada' ? 300 : x.sub ? 300 : 0), x });
    }
    const out = r.sort((a, b) => a.s - b.s).slice(0, 30).map(y => y.x);
    for (const x of out) { if (x.fel === 'strada' && x.pts.length > 1) { x.pts = [x.pts.reduce((a, p) => (dist(p, o) < dist(a, o) ? p : a))]; x.snaps = undefined; } this.masoara(x); }
    return out;
  }
  /** contururile zonei în care ajungi pe jos, pentru fiecare minut de la 1 la 20 */
  contururi(max = 20): P[][][] { return this.field ? contururi(this.graf, this.field, max) : []; }
}
