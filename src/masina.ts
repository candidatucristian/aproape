// Drumul cu mașina: respectă sensurile unice și virajele interzise. Se calculează tot pe telefon.
import { Heap, dist, nearest, slice, type P, type Path } from './graf';
import { cheie, scurt, type Dir, type Pas } from './ghid';

const CELL = 160, GIR = 8, PRIVAT = 4;
/** un nod de pe traseu în care aveai de ales; iesire = a câta ieșire din sensul giratoriu */
interface Nod { at: number; alt: number }
interface Giratie { a: number; b: number; iesire: number }
/** sec[i] = secunde de la start până la pts[i]; rest = metri de mers pe jos de unde oprești până la loc */
export interface DrumAuto extends Path { sec: number[]; noduri: Nod[]; gir: Giratie[]; rest: number }
interface Lipit { e: number; t: number; p: P; off: number }

const grade = (a: P, b: P) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const dif = (a: number, b: number) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

export class Auto {
  n: number; m: number; u: Uint32Array; v: Uint32Array; len: Uint16Array; name: Uint16Array; vit: Uint8Array; fl: Uint8Array;
  private go: Uint32Array; private xy: Int16Array; private gp: Int16Array; private start: Uint32Array; private adj: Uint32Array; private cells = new Map<number, number[]>();
  private oprit = new Map<number, number[]>(); /** direcția în care pornești și ajungi pe fiecare stradă, pentru ambele sensuri */ private b0: Float32Array; private b1: Float32Array;

  constructor(buf: ArrayBuffer) {
    const h = new Uint32Array(buf, 0, 5); if (h[0] !== 0x41505233) throw new Error('graf auto necunoscut');
    const n = (this.n = h[1]), m = (this.m = h[2]), k = h[3], r = h[4]; let o = 20; const take = (b: number) => { const a = o; o += b; return a; };
    this.u = new Uint32Array(buf, take(m * 4), m); this.v = new Uint32Array(buf, take(m * 4), m); this.go = new Uint32Array(buf, take((m + 1) * 4), m + 1);
    const R = new Uint32Array(buf, take(r * 8), r * 2); this.xy = new Int16Array(buf, take(n * 4), n * 2); this.gp = new Int16Array(buf, take(k * 4), k * 2);
    this.len = new Uint16Array(buf, take(m * 2), m); this.name = new Uint16Array(buf, take(m * 2), m); this.vit = new Uint8Array(buf, take(m), m); this.fl = new Uint8Array(buf, take(m), m);
    for (let i = 0; i < r; i++) { const a = this.oprit.get(R[2 * i]); if (a) a.push(R[2 * i + 1]); else this.oprit.set(R[2 * i], [R[2 * i + 1]]); }
    // străzile pe care poți pleca din fiecare nod, cu sensul lor: 2·stradă + (0 = de la u la v, 1 = invers)
    const c = new Uint32Array(n + 1); for (let e = 0; e < m; e++) { if (this.fl[e] & 1) c[this.u[e] + 1]++; if (this.fl[e] & 2) c[this.v[e] + 1]++; }
    for (let i = 0; i < n; i++) c[i + 1] += c[i]; this.start = c.slice(); this.adj = new Uint32Array(c[n]); const at = c.slice();
    for (let e = 0; e < m; e++) { if (this.fl[e] & 1) this.adj[at[this.u[e]]++] = 2 * e; if (this.fl[e] & 2) this.adj[at[this.v[e]]++] = 2 * e + 1; }
    this.b0 = new Float32Array(2 * m); this.b1 = new Float32Array(2 * m);
    for (let e = 0; e < m; e++) {
      const g = this.geom(e), l = g.length, a = grade(g[0], g[1]), b = grade(g[l - 2], g[l - 1]); this.b0[2 * e] = a; this.b1[2 * e] = b; this.b0[2 * e + 1] = b + Math.PI; this.b1[2 * e + 1] = a + Math.PI;
      const seen = new Set<number>();
      for (let i = 0; i + 1 < l; i++) { const s = Math.max(1, Math.ceil(dist(g[i], g[i + 1]) / (CELL / 2))); for (let j = 0; j <= s; j++) seen.add(this.key(Math.floor((g[i][0] + (g[i + 1][0] - g[i][0]) * j / s) / CELL), Math.floor((g[i][1] + (g[i + 1][1] - g[i][1]) * j / s) / CELL))); }
      for (const q of seen) { const a = this.cells.get(q); if (a) a.push(e); else this.cells.set(q, [e]); }
    }
  }
  private key(i: number, j: number) { return (i + 4096) * 8192 + (j + 4096); }
  private node(i: number): P { return [this.xy[2 * i] / 2, this.xy[2 * i + 1] / 2]; }
  geom(e: number): P[] { const g: P[] = [this.node(this.u[e])]; for (let i = this.go[e]; i < this.go[e + 1]; i++) g.push([this.gp[2 * i] / 2, this.gp[2 * i + 1] / 2]); g.push(this.node(this.v[e])); return g; }
  L(e: number) { return this.len[e] / 2; }
  private sec(e: number) { return (this.L(e) * 3.6) / this.vit[e] * (this.fl[e] & PRIVAT ? 4 : 1); }

  /** străzile de lângă un punct, de la cea mai apropiată */
  lipeste(p: P, max: number): Lipit[] {
    const out: Lipit[] = [], seen = new Set<number>(), k = Math.ceil(max / CELL), ci = Math.floor(p[0] / CELL), cj = Math.floor(p[1] / CELL);
    for (let i = ci - k; i <= ci + k; i++) for (let j = cj - k; j <= cj + k; j++) for (const e of this.cells.get(this.key(i, j)) ?? []) {
      if (seen.has(e)) continue; seen.add(e); const q = nearest(this.geom(e), p); if (q.off <= max) out.push({ e, t: Math.min(1, q.at / Math.max(.01, q.len)), p: q.p, off: q.off });
    }
    return out.sort((a, b) => a.off - b.off);
  }

  /** Cel mai rapid drum de la un punct la oricare dintre intrările unui loc. curs = încotro mergi deja (grade, 0 = nord). */
  traseu(from: P, spre: P[], curs?: number): DrumAuto | null {
    const S = this.lipeste(from, 60).slice(0, 6); if (!S.length) { const q = this.lipeste(from, 500)[0]; if (!q) return null; S.push(q); }
    const s0 = S[0].off, D = 2 * this.m, d = new Float32Array(D).fill(Infinity), via = new Int32Array(D).fill(-1), heap = new Heap(), inceput = new Map<number, Lipit>();
    // te poți opri pe orice stradă din apropiere; restul se face pe jos, așa că metrii aceia costă
    const F = new Map<number, { q: Lipit; w: number; x: P }[]>();
    for (const x of spre) { let L = this.lipeste(x, 90); if (!L.length) L = this.lipeste(x, 700).slice(0, 3); const o = L[0]?.off ?? 0; for (const q of L) if (q.off < o + 45) { const a = F.get(q.e), y = { q, w: (q.off - o) * 1.6 + (this.fl[q.e] & PRIVAT ? 20 : 0), x }; if (a) a.push(y); else F.set(q.e, [y]); } }
    if (!F.size) return null;
    let bun = Infinity, cap: { k: number; din?: number; f: { q: Lipit; w: number; x: P }; direct?: Lipit } | null = null;
    const c0 = curs === undefined ? null : ((90 - curs) * Math.PI) / 180;
    for (const q of S) for (const s of [0, 1]) if (this.fl[q.e] >> s & 1) {
      if (q.off > s0 + 25) continue;
      const k = 2 * q.e + s, g = this.geom(q.e), i = nearest(g, q.p).i, dir = grade(g[i], g[i + 1]) + (s ? Math.PI : 0), pen = (q.off - s0) * 2 + (c0 === null ? 0 : Math.abs(dif(c0, dir)) > 1.7 ? 45 : 0), t = s ? 1 - q.t : q.t, w = pen + this.sec(q.e) * (1 - t);
      for (const f of F.get(q.e) ?? []) { const tf = s ? 1 - f.q.t : f.q.t, z = pen + this.sec(q.e) * (tf - t) + f.w; if (tf >= t && z < bun) { bun = z; cap = { k, f, direct: q }; } }
      if (w < d[k]) { d[k] = w; via[k] = -2; inceput.set(k, q); heap.push(w, k); }
    }
    while (heap.size) {
      const w = heap.topKey(), k = heap.pop(); if (w >= bun) break; if (w > d[k] + 1e-3) continue;
      const e = k >> 1, x = k & 1 ? this.u[e] : this.v[e], no = this.oprit.get(k), a = this.start[x], b = this.start[x + 1];
      for (let i = a; i < b; i++) {
        const q = this.adj[i], f = q >> 1; if (f === e && b - a > 1) continue; // întors pe loc doar la capătul unei înfundături
        if (no?.includes(q)) continue;
        const t = dif(this.b1[k], this.b0[q]), m = Math.abs(t), base = w + (f === e ? 25 : m < .6 ? 0 : t > 0 ? (m > 2.4 ? 28 : 8) : m > 2.4 ? 18 : 4), z = base + this.sec(f);
        for (const y of F.get(f) ?? []) { const c = base + this.sec(f) * (q & 1 ? 1 - y.q.t : y.q.t) + y.w; if (c < bun) { bun = c; cap = { k: q, din: k, f: y }; } }
        if (z < d[q] - 1e-3) { d[q] = z; via[q] = k; heap.push(z, q); }
      }
    }
    if (!cap) return null;
    // refacem drumul de la capăt spre început
    const lant: number[] = [cap.k]; for (let k = cap.din ?? -1; k >= 0 && lant.length < D; k = via[k]) lant.push(k); lant.reverse();
    const st = cap.direct ?? inceput.get(lant[0]); if (!st) return null;
    const pts: P[] = [from], names: number[] = [], kinds: number[] = [], cum = [0], sec = [0], noduri: Nod[] = [], gir: Giratie[] = [];
    const add = (p: P, name: number, kind: number, vit: number) => { const a = pts[pts.length - 1], l = dist(a, p); if (l < .05) return; pts.push(p); names.push(name); kinds.push(kind); cum.push(cum[cum.length - 1] + l); sec.push(sec[sec.length - 1] + (l * 3.6) / vit); };
    add(st.p, 0, 9, 12);
    let rot: Giratie | null = null;
    for (const [i, k] of lant.entries()) {
      const e = k >> 1, s = k & 1, prim = i === 0, ultim = i === lant.length - 1, r = !!(this.fl[e] & GIR); let g = this.geom(e);
      const a = prim ? st.t : s ? 1 : 0, b = ultim ? cap.f.q.t : s ? 0 : 1; g = a <= b ? slice(g, a, b) : slice(g, b, a).reverse();
      const at = cum[cum.length - 1];
      if (!prim) {
        const x = s ? this.v[e] : this.u[e]; let alt = 0, afara = 0; for (let j = this.start[x]; j < this.start[x + 1]; j++) { const q = this.adj[j]; if (q >> 1 === e || q >> 1 === lant[i - 1] >> 1) continue; alt++; if (!(this.fl[q >> 1] & GIR) && !(this.fl[q >> 1] & PRIVAT)) afara = 1; }
        noduri.push({ at, alt });
        const d = dif(this.b1[lant[i - 1]], this.b0[k]), m = Math.abs(d); if (m > .6) sec[sec.length - 1] += m > 2.4 ? 20 : d > 0 ? 8 : 4;
        if (rot && r) rot.iesire += afara;
      }
      if (r && !rot) rot = { a: at, b: at, iesire: 1 };
      for (let j = 1; j < g.length; j++) add(g[j], this.name[e], r ? 8 : this.fl[e] & PRIVAT ? 5 : 0, this.vit[e]);
      if (rot && (!r || ultim)) { if (!r) { rot.b = at; gir.push(rot); } rot = null; }
    }
    return pts.length < 2 ? null : { pts, names, kinds, cum, len: cum[cum.length - 1], sec, noduri, gir, rest: dist(pts[pts.length - 1], cap.f.x) };
  }
}
/** secunde rămase până la capăt, când ești la s metri de start */
export function secRamase(d: DrumAuto, s: number) {
  let lo = 0, hi = d.cum.length - 1; while (lo < hi - 1) { const m = (lo + hi) >> 1; if (d.cum[m] <= s) lo = m; else hi = m; }
  const l = d.cum[hi] - d.cum[lo], t = l ? Math.max(0, Math.min(1, (s - d.cum[lo]) / l)) : 0; return d.sec[d.sec.length - 1] - d.sec[lo] - (d.sec[hi] - d.sec[lo]) * t;
}

const NR = ['', 'prima ieșire', 'a 2-a ieșire', 'a 3-a ieșire', 'a 4-a ieșire', 'a 5-a ieșire', 'a 6-a ieșire', 'a 7-a ieșire', 'a 8-a ieșire'];
/** Indicațiile de condus: se spune ceva doar unde ai de ales. */
export function indicatiiAuto(d: DrumAuto, strazi: string[], dest: string): Pas[] {
  const { pts, cum, names, kinds, len } = d;
  const pe = (s: number): P => { let i = 0; while (i < cum.length - 2 && cum[i + 1] < s) i++; const l = cum[i + 1] - cum[i], t = l ? Math.max(0, Math.min(1, (s - cum[i]) / l)) : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]; };
  /** strada pe care ajungi după s metri: primul nume care ține măcar câțiva metri */
  const nume = (s: number) => { for (let i = 0, l = 0; i < names.length; i++) { if (cum[i + 1] <= s + 4) continue; if (cum[i] > s + 90) break; if (!names[i] || kinds[i] === 8) continue; l += cum[i + 1] - Math.max(s, cum[i]); if (l > 12) return strazi[names[i]]; } return ''; };
  const out: Pas[] = [{ at: 0, len: 0, dir: 'inainte', street: nume(0), text: 'Înainte' + (nume(0) ? ' pe ' + scurt(nume(0)) : '') }];
  const add = (at: number, dir: Dir, text: string, street: string) => { out.push({ at, len: 0, dir, street, text: text + (street ? ' pe ' + scurt(street) : '') }); };
  const M: { at: number; fn: () => void }[] = [], G = d.gir.filter(g => g.b - g.a > 4);
  for (const g of G) M.push({ at: g.a, fn: () => add(g.a, 'giratoriu', `La sensul giratoriu, ${NR[g.iesire] ?? 'ieșirea ' + g.iesire}`, nume(g.b)) });
  // nodurile apropiate (bulevarde cu două sensuri) se judecă împreună
  const N = d.noduri.filter(n => n.alt > 0 && n.at > 5 && len - n.at > 8 && !G.some(g => n.at > g.a - 12 && n.at < g.b + 14)), grup: Nod[][] = [];
  for (const n of N) { const g = grup[grup.length - 1]; if (g && n.at - g[g.length - 1].at < 26 && n.at - g[0].at < 60) g.push(n); else grup.push([n]); }
  for (const g of grup) {
    const a = g[0].at, b = g[g.length - 1].at, i = grade(pe(Math.max(0, a - 22)), pe(Math.max(0, a - 3))), o = grade(pe(Math.min(len, b + 4)), pe(Math.min(len, b + 24))), t = (dif(i, o) * 180) / Math.PI, m = Math.abs(t), l = t > 0;
    if (m < 24) continue;
    const s = nume(b + 2), inainte = nume(Math.max(0, a - 30)); if (m < 48 && s && cheie(s) === cheie(inainte)) continue;
    M.push({ at: a, fn: () => add(a, m > 150 ? 'intoarce' : m < 48 ? (l ? 'usor-stanga' : 'usor-dreapta') : l ? 'stanga' : 'dreapta', m > 150 ? 'Întoarce' : m < 48 ? (l ? 'Ține stânga' : 'Ține dreapta') : l ? 'La stânga' : 'La dreapta', s) });
  }
  M.sort((a, b) => a.at - b.at).forEach(m => m.fn());
  // când strada își schimbă numele fără viraj, o spunem doar dacă urmează o bucată lungă
  const nou: Pas[] = []; out.push({ at: len, len: 0, dir: 'sosire', street: '', text: dest });
  for (let i = 0; i + 1 < out.length; i++) {
    const p = out[i], q = out[i + 1]; nou.push(p); let s = p.street, at = p.at;
    for (let j = 0; j < names.length; j++) {
      const n = strazi[names[j]]; if (!n || kinds[j] === 8 || cum[j] < at + 60 || cum[j] > q.at - 250 || (s && cheie(n) === cheie(s))) continue;
      let l = 0; for (let k = j; k < names.length && cum[k] < q.at; k++) { if (names[k] && cheie(strazi[names[k]]) !== cheie(n)) break; l += cum[k + 1] - cum[k]; }
      if (l < 250) continue; nou.push({ at: cum[j], len: 0, dir: 'inainte', street: n, text: 'Continuă pe ' + scurt(n) }); s = n; at = cum[j];
    }
  }
  nou.push(out[out.length - 1]); for (let i = 0; i + 1 < nou.length; i++) nou[i].len = nou[i + 1].at - nou[i].at;
  return nou;
}
