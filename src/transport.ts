// Metrou, tramvai, autobuz, troleibuz: ce iei, de unde, unde schimbi. Se calculează tot pe telefon,
// după orarul oficial: nu știm unde e vehiculul acum, ci cât de des trece la ora asta.
import { PAS, dist, type Field, type Graf, type P, type Path, type Snap } from './graf';
import type { Baza, Loc } from './date';

export type FelLinie = 'm' | 't' | 'o' | 'b';
interface VarBrut { d: string; s: number[]; t: number[]; g: number[]; a: number[]; h: number[][] }
export interface LiniiBrut { orar: [string, string]; st: [string, number, number, number[]?][]; l: { n: string; f: FelLinie; c: string; v: VarBrut[] }[] }
export interface Linie { n: string; f: FelLinie; c: string }
interface Var { l: Linie; nr: number; d: string; s: number[]; /** minute de la prima stație */ t: number[]; g: number[]; a: number[]; h: number[][] }
type Intrare = Snap & { /** punctul în care se termină mersul */ la: P };
interface Statie { n: string; p: P; /** intrările, la metrou */ e: P[]; v: [number, number][]; snaps?: Intrare[]; vecini?: { i: number; min: number; m: number }[] }

export interface EtMers { fel: 'mers'; path: Path; min: number; spre: string }
export interface EtLinie { fel: 'linie'; l: Linie; spre: string; de: string; la: string; /** numele stațiilor, de la urcare la coborâre */ st: string[]; /** metri de la urcare și minute până la fiecare stație */ at: number[]; tm: number[]; path: Path; min: number; asteapta: number; interval: number; /** alte linii care fac același drum */ alte: Linie[] }
export interface Calatorie { et: (EtMers | EtLinie)[]; min: number; mers: number; linii: EtLinie[] }

const LIM = 1500, DEPARTE = 3000, SCHIMB = 260, RUNDE = 4;
/** cât stai în stație, în medie: jumătate din interval, dar nu mai mult de un sfert de oră, că la liniile rare te uiți la orar */
const astept = (interval: number) => Math.min(interval / 2, 15);
const URCARE: Record<FelLinie, number> = { m: 2.5, t: .7, o: .7, b: .7 };
export type Ales = '' | 'm' | 't' | 'b';
const bun = (f: FelLinie, a: Ales) => !a || f === a || (a === 'b' && f === 'o');
export type FelStatie = 'm' | 't' | 'b';
export interface LiniaDe { l: Linie; /** încotro pleacă din stația asta */ spre: string[]; /** minute între două plecări; Infinity = nu circulă acum */ interval: number; /** te duce direct lângă destinație: unde cobori, după câte stații și minute, și câți metri mai ai pe jos */ pana: { la: string; st: number; min: number; m: number } | null }
export interface StatieDe { n: string; f: FelStatie; p: P; /** metri de mers până la ea */ m: number; /** întâi cele care te duc unde vrei, apoi cele care trec mai des */ linii: LiniaDe[] }
/** aceeași stație are câteodată peroane cu nume puțin diferite: „Gara de Nord 2 (M4)” */
export const numeSt = (n: string) => n.replace(/ \(M\d\)$/, '').replace(/ \d$/, '');

export class Transport {
  st: Statie[]; vars: Var[] = []; orar: [string, string];
  private cel = new Map<number, number[]>();
  constructor(b: LiniiBrut, private graf: Graf) {
    this.orar = b.orar;
    this.st = b.st.map(([n, x, y, e]) => ({ n, p: [x, y] as P, e: e?.length ? Array.from({ length: e.length / 2 }, (_, i) => [e[2 * i], e[2 * i + 1]] as P) : [[x, y] as P], v: [] }));
    for (const x of b.l) { const l: Linie = { n: x.n, f: x.f, c: x.c }; for (const v of x.v) { const nr = this.vars.length; this.vars.push({ l, nr, d: v.d, s: v.s, t: v.t.map(q => q / 12), g: v.g, a: v.a, h: v.h }); v.s.forEach((s, i) => this.st[s].v.push([nr, i])); } }
    this.st.forEach((s, i) => { for (const p of s.e) { const k = this.k(p); const a = this.cel.get(k); if (a) { if (!a.includes(i)) a.push(i); } else this.cel.set(k, [i]); } });
  }
  private k(p: P) { return (Math.floor(p[0] / 400) + 512) * 1024 + Math.floor(p[1] / 400) + 512; }
  private inJur(p: P, r: number) { const o = new Set<number>(), n = Math.ceil(r / 400); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const s of this.cel.get(this.k([p[0] + i * 400, p[1] + j * 400])) ?? []) if (this.st[s].e.some(q => dist(q, p) <= r)) o.add(s); return o; }
  /** de unde de pe străzi ajungi în stație; la metrou, din orice stradă de lângă intrare, ca și în liste */
  private snaps(s: Statie): Intrare[] { return (s.snaps ??= s.e.flatMap(p => { const a = s.v.some(([v]) => this.vars[v].l.f === 'm') ? this.graf.around(p, 35) : [], u = a.length ? null : this.graf.snap(p, 160); return (u ? [u] : a).map(q => ({ ...q, la: q.off ? p : q.p })); })); }
  private vecini(i: number) {
    const s = this.st[i]; if (s.vecini) return s.vecini; const o: { i: number; min: number; m: number }[] = [];
    for (const e of s.e) for (const j of this.inJur(e, SCHIMB)) if (j !== i) {
      const q = this.st[j], m = Math.min(...s.e.flatMap(a => q.e.map(b => dist(a, b)))) * 1.25, metrou = s.e.length && q.e.length && this.fel(i) === 'm' && this.fel(j) === 'm';
      if (!o.some(x => x.i === j)) o.push({ i: j, m, min: metrou && q.n === s.n ? 2 : m / PAS + (this.fel(i) === 'm' ? 1.5 : 0) });
    }
    return (s.vecini = o);
  }
  private fel(i: number): FelLinie { const v = this.st[i].v[0]; return v ? this.vars[v[0]].l.f : 'b'; }
  /** minute între două plecări la ora la care ajunge vehiculul în stația i; Infinity = nu circulă */
  private interval(v: Var, i: number, zi: number, min: number) { const h = Math.floor((min - v.t[i]) / 60), n = v.h[zi][((h % 24) + 24) % 24]; return n ? 60 / n : Infinity; }

  private are(i: number, a: Ales) { return !a || this.st[i].v.some(([v]) => bun(this.vars[v].l.f, a)); }
  /** stațiile din care ajungi pe jos la x, cu metrii de mers */
  iesiri(baza: Baza, x: Loc, ales: Ales, lim: number): Map<number, number> {
    const g = this.graf, D = g.distante(baza.snaps(x), lim), o = new Map<number, number>();
    for (const p of x.pts) for (const i of this.inJur(p, lim)) if (!o.has(i) && this.are(i, ales)) { let b = Infinity; for (const s of this.snaps(this.st[i])) { const L = g.L(s.e); b = Math.min(b, D[g.u[s.e]] + L * s.t + s.off, D[g.v[s.e]] + L * (1 - s.t) + s.off); } if (b <= lim) o.set(i, b); }
    return o;
  }
  /** Cea mai apropiată stație de un fel și ce linii pleacă din ea. `pana`: stațiile de lângă destinație. */
  langa(f: Field, ales: FelStatie, cand: Date, pana: Map<number, number>): StatieDe | null {
    const zi = cand.getDay() === 0 ? 2 : cand.getDay() === 6 ? 1 : 0, acum = cand.getHours() * 60 + cand.getMinutes(); let b = -1, m = Infinity, p: P = f.from;
    for (const raza of [500, LIM, DEPARTE, 9000]) { for (const i of this.inJur(f.from, raza)) if (this.are(i, ales)) for (const s of this.snaps(this.st[i])) { const d = this.graf.reach(f, s); if (d < m) { m = d; b = i; p = s.p; } } if (m <= raza) break; }
    if (b < 0) return null; const n = numeSt(this.st[b].n), o = new Map<Linie, LiniaDe>();
    // peroanele ei: de cealaltă parte a străzii pleacă în sens invers
    for (const i of this.inJur(this.st[b].p, 260)) if (numeSt(this.st[i].n) === n) for (const [nr, k] of this.st[i].v) {
      const v = this.vars[nr]; if (!bun(v.l.f, ales) || k === v.s.length - 1) continue; const int = this.interval(v, k, zi, acum + m / PAS);
      let x = o.get(v.l); if (!x) o.set(v.l, (x = { l: v.l, spre: [], interval: Infinity, pana: null })); if (int < x.interval) x.interval = int; if (!x.spre.includes(v.d) && numeSt(v.d) !== n) int < Infinity ? x.spre.unshift(v.d) : x.spre.push(v.d);
      for (let q = k + 1; q < v.s.length; q++) { const mm = pana.get(v.s[q]); if (mm === undefined) continue; const t = v.t[q] - v.t[k]; if (!x.pana || t + mm / PAS < x.pana.min + x.pana.m / PAS) x.pana = { la: this.st[v.s[q]].n, st: q - k, min: t, m: mm }; }
    }
    const toate = [...o.values()], acumTrec = toate.filter(x => x.interval < Infinity), cost = (x: LiniaDe) => (x.pana ? x.pana.min + x.pana.m / PAS + astept(x.interval) : 1000 + Math.min(x.interval, 999));
    return { n, f: ales, p, m, linii: (acumTrec.length ? acumTrec : toate).sort((x, y) => cost(x) - cost(y)) };
  }

  /** Până la 3 variante, de la cea mai rapidă. Întoarce [] dacă la ora asta nu circulă nimic potrivit. */
  cauta(baza: Baza, f: Field, x: Loc, cand: Date, ales: Ales = ''): Calatorie[] {
    const zi = cand.getDay() === 0 ? 2 : cand.getDay() === 6 ? 1 : 0, min0 = cand.getHours() * 60 + cand.getMinutes();
    const g = this.graf, acces = new Map<number, { m: number; e: number }>();
    for (const raza of [LIM, DEPARTE]) { for (const i of this.inJur(f.from, raza)) { if (!this.are(i, ales)) continue; let b = { m: Infinity, e: 0 }; this.snaps(this.st[i]).forEach((s, e) => { const m = g.reach(f, s); if (m < b.m) b = { m, e }; }); if (b.m <= raza) acces.set(i, b); } if (acces.size) break; }
    if (!acces.size) return [];
    let iesire = this.iesiri(baza, x, ales, LIM); if (!iesire.size && ales) iesire = this.iesiri(baza, x, ales, DEPARTE); if (!iesire.size) return [];
    const gasite: Calatorie[] = [], chei = new Set<string>(), adauga = (r: Drum[]) => { for (const d of r) { const c = this.reface(baza, f, x, d, zi, min0, acces, iesire); if (!c) continue; const k = c.linii.map(l => l.l.n + l.la).join('|'); if (chei.has(k)) continue; chei.add(k); gasite.push(c); } };
    const r1 = this.runde(acces, iesire, zi, min0, ales, new Set()); adauga(r1);
    if (r1.length) for (const fara of new Set(r1.slice(0, 2).map(d => this.vars[d[0].v].l))) adauga(this.runde(acces, iesire, zi, min0, ales, new Set([fara])).slice(0, 1));
    gasite.sort((a, b) => a.min - b.min);
    // rămân doar variantele care chiar ajută: apropiate ca timp, cu mai puține schimbări sau mai puțin mers
    // și nu apare de două ori același drum, doar cu altă linie care merge pe acolo
    const laFel = (a: Calatorie, b: Calatorie) => a.linii.length === b.linii.length && a.linii.every((p, i) => { const q = b.linii[i]; return p.la === q.la && (p.l === q.l || q.alte.includes(p.l)); });
    const bune: Calatorie[] = []; for (const c of gasite) if (bune.some(b => laFel(c, b))) continue; else if (!bune.length || (bune.length < 3 && c.min <= bune[0].min * 1.5 + 6 && !bune.some(b => b.linii.length <= c.linii.length && b.mers <= c.mers - 0 && b.min < c.min - 9))) bune.push(c);
    return bune;
  }

  private runde(acces: Map<number, { m: number }>, iesire: Map<number, number>, zi: number, min0: number, ales: Ales, fara: Set<Linie>): Drum[] {
    const n = this.st.length, best = new Float32Array(n).fill(Infinity); let prev = new Float32Array(n).fill(Infinity);
    /** cum am ajuns în fiecare stație, pe runde: vehicul (var, urcare, coborâre) și, eventual, câțiva pași între stații */
    const urme: Map<number, { v: number; a: number; b: number; din: number }>[] = [], out: Drum[] = []; let marc = new Set<number>(), fin = Infinity;
    for (const [i, { m }] of acces) { prev[i] = best[i] = min0 + m / PAS; marc.add(i); }
    for (let r = 0; r < RUNDE && marc.size; r++) {
      const cur = new Float32Array(n).fill(Infinity), u = new Map<number, { v: number; a: number; b: number; din: number }>(), q = new Map<number, number>(); let nou = new Set<number>();
      for (const s of marc) for (const [v, i] of this.st[s].v) { const l = this.vars[v].l; if (!bun(l.f, ales) || fara.has(l)) continue; const j = q.get(v); if (j === undefined || i < j) q.set(v, i); }
      for (const [nr, i0] of q) {
        const v = this.vars[nr]; let baza = Infinity, a = -1;
        for (let i = i0; i < v.s.length; i++) {
          const s = v.s[i];
          if (a >= 0) { const t = baza + v.t[i]; if (t < best[s] - .01 && t < fin) { cur[s] = best[s] = t; u.set(s, { v: nr, a, b: i, din: v.s[a] }); nou.add(s); } }
          if (prev[s] < Infinity) { const int = this.interval(v, i, zi, prev[s]); if (int < Infinity) { const t = prev[s] + astept(int) + URCARE[v.l.f] - v.t[i]; if (t < baza) { baza = t; a = i; } } }
        }
      }
      let cap = -1, capMin = Infinity;
      for (const s of nou) { const m = iesire.get(s); if (m !== undefined) { const t = cur[s] + m / PAS + (this.fel(s) === 'm' ? 1.5 : 0); if (t < capMin) { capMin = t; cap = s; } } }
      // schimbări: câțiva pași până la altă stație
      for (const s of [...nou]) for (const y of this.vecini(s)) { const t = cur[s] + y.min; if (t < best[y.i] - .01 && t < fin) { best[y.i] = cur[y.i] = t; u.set(y.i, { ...u.get(s)!, din: u.get(s)!.din, pas: s } as any); nou.add(y.i); } }
      urme.push(u);
      if (cap >= 0 && capMin < fin - .5) { fin = capMin; const d: Drum = []; let s = cap; for (let k = r; k >= 0; k--) { const z = urme[k].get(s)!; d.unshift({ v: z.v, a: z.a, b: z.b }); s = z.din; } out.push(d); }
      prev = cur; marc = nou;
    }
    return out.reverse();
  }

  private forma(v: Var, a: number, b: number): { path: Path; at: number[] } {
    const p: P[] = []; let x = 0, y = 0; for (let i = 0; i < v.g.length; i += 2) p.push([x += v.g[i], y += v.g[i + 1]]);
    const cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + dist(p[i - 1], p[i]));
    const la = (s: number): P => { let i = 0; while (i < cum.length - 2 && cum[i + 1] < s) i++; const l = cum[i + 1] - cum[i], t = l ? Math.max(0, Math.min(1, (s - cum[i]) / l)) : 0; return [p[i][0] + (p[i + 1][0] - p[i][0]) * t, p[i][1] + (p[i + 1][1] - p[i][1]) * t]; };
    const s0 = v.a[a], s1 = Math.max(s0 + 1, v.a[b]), pts = [la(s0), ...p.filter((_, i) => cum[i] > s0 + .5 && cum[i] < s1 - .5), la(s1)], c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + dist(pts[i - 1], pts[i]));
    const len = c[c.length - 1], k = len / (s1 - s0);
    return { path: { pts, names: pts.slice(1).map(() => 0), kinds: pts.slice(1).map(() => 0), cum: c, len }, at: v.a.slice(a, b + 1).map(q => Math.max(0, Math.min(len, (q - s0) * k))) };
  }
  /** alte linii care merg din aceeași stație (sau de lângă ea) până la aceeași coborâre, cam la fel de repede */
  private alte(v: Var, a: number, b: number, zi: number, min: number) {
    const A = new Set([v.s[a]]), B = new Set([v.s[b]]), n1 = this.st[v.s[a]], n2 = this.st[v.s[b]], t = v.t[b] - v.t[a], out = new Map<Linie, number>(); let n = 0;
    for (const i of this.inJur(n1.p, 45)) if (this.st[i].n === n1.n) A.add(i); for (const i of this.inJur(n2.p, 70)) if (this.st[i].n === n2.n) B.add(i);
    for (const s of A) for (const [nr, i] of this.st[s].v) { const w = this.vars[nr]; if (w.l.f !== v.l.f && !(w.l.f !== 'm' && v.l.f !== 'm')) continue; const j = w.s.findIndex((q, k) => k > i && B.has(q)); if (j < 0 || w.t[j] - w.t[i] > t * 1.25 + 2) continue; const int = this.interval(w, i, zi, min); if (int === Infinity) continue; n += 1 / int; if (w.l !== v.l) out.set(w.l, Math.min(out.get(w.l) ?? 999, int)); }
    return { alte: [...out].sort((x, y) => x[1] - y[1]).map(x => x[0]).slice(0, 4), interval: n ? 1 / n : this.interval(v, a, zi, min) };
  }
  private reface(baza: Baza, f: Field, x: Loc, d: Drum, zi: number, min0: number, acces: Map<number, { m: number; e: number }>, iesire: Map<number, number>): Calatorie | null {
    const g = this.graf, et: Calatorie['et'] = []; let t = min0, camp = f, unde: Snap[] = [];
    for (const [i, z] of d.entries()) {
      const v = this.vars[z.v], s = this.st[v.s[z.a]], sn = this.snaps(s), metrou = v.l.f === 'm';
      // pe jos până la stație: prima dată de unde ești, apoi de unde ai coborât
      const din = i ? this.st[this.vars[d[i - 1].v].s[d[i - 1].b]] : null, aici = din && (din === s || (din.n === s.n && metrou && this.vars[d[i - 1].v].l.f === 'm'));
      if (!aici) {
        const q = i ? sn.reduce((a, b) => (g.reach(camp, b) < g.reach(camp, a) ? b : a), sn[0]) : sn[acces.get(v.s[z.a])!.e]; if (!q) return null;
        const p = g.path(camp, q, q.la); if (!p) return null; const m = p.len / PAS; et.push({ fel: 'mers', path: p, min: m, spre: s.n }); t += m;
      } else t += 2;
      const { alte, interval } = this.alte(v, z.a, z.b, zi, t), a = astept(interval) + URCARE[v.l.f], { path, at } = this.forma(v, z.a, z.b), r = v.t[z.b] - v.t[z.a];
      et.push({ fel: 'linie', l: v.l, spre: v.d, de: s.n, la: this.st[v.s[z.b]].n, st: v.s.slice(z.a, z.b + 1).map(q => this.st[q].n), at, tm: v.t.slice(z.a, z.b + 1).map(q => q - v.t[z.a]), path, min: r + (metrou ? 1.5 : 0), asteapta: a + (aici ? 2 : 0), interval, alte }); // la metrou, și urcatul până la stradă
      t += a + r; const c = this.st[v.s[z.b]]; unde = this.snaps(c); if (!unde.length) return null; if (metrou) t += 1.5;
      // de unde ieși: intrarea cea mai apropiată de ce urmează
      const tinta = i + 1 < d.length ? this.st[this.vars[d[i + 1].v].s[d[i + 1].a]].p : x.pts.reduce((a, b) => (dist(a, c.p) < dist(b, c.p) ? a : b));
      const e = c.e.reduce((a, b) => (dist(a, tinta) <= dist(b, tinta) ? a : b)); const k = g.field(e, i + 1 < d.length ? 1200 : Math.max(LIM * 1.6, (iesire.get(v.s[z.b]) ?? 0) * 1.4)); if (!k) return null; camp = k;
    }
    let b: Snap | null = null, m = Infinity; for (const s of baza.snaps(x)) { const r = g.reach(camp, s); if (r < m) { m = r; b = s; } }
    if (!b) return null; const p = g.path(camp, b, b.off ? x.pts.reduce((a, q) => (dist(q, b!.p) < dist(a, b!.p) ? q : a)) : b.p); if (!p) return null;
    if (p.len > 15) { et.push({ fel: 'mers', path: p, min: p.len / PAS, spre: x.n }); t += p.len / PAS; }
    return { et, min: t - min0, mers: et.reduce((s, e) => s + (e.fel === 'mers' ? e.path.len : 0), 0), linii: et.filter((e): e is EtLinie => e.fel === 'linie') };
  }
}
type Drum = { v: number; a: number; b: number }[];
