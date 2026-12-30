// Graful pietonal: aici se calculează, direct pe telefon, distanțele și traseele.
// Coordonatele sunt în metri față de Piața Universității (x spre est, y spre nord).

import { desfa } from './strans';

export type P = [number, number];
export const ORIG: P = [26.1025, 44.4353];
const KX = 111320 * Math.cos((ORIG[1] * Math.PI) / 180), KY = 111132;
export const toM = (lon: number, lat: number): P => [(lon - ORIG[0]) * KX, (lat - ORIG[1]) * KY];
export const toLL = (p: P): P => [p[0] / KX + ORIG[0], p[1] / KY + ORIG[1]];
export const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Viteza de mers folosită peste tot: 80 m pe minut (4,8 km/h). */
export const PAS = 80;
export const minute = (m: number) => Math.max(1, Math.round(m / PAS));

/** Un punct lipit de cea mai apropiată stradă. */
export interface Snap { e: number; t: number; p: P; off: number }
export interface Field { from: P; snap: Snap; d: Float32Array; via: Int32Array; /** până la câți metri s-a calculat */ lim: number }
export interface Leg { p: P; name: number; kind: number }
/** pts[i] → pts[i+1] are numele names[i] și felul kinds[i]; cum[i] = metri de la start */
export interface Path { pts: P[]; names: number[]; kinds: number[]; cum: number[]; len: number }

const CELL = 80;

export class Graf {
  n: number; m: number;
  u: Uint32Array; v: Uint32Array; go: Uint32Array;
  xy: Int16Array; gp: Int16Array;
  len: Uint16Array; name: Uint16Array; kind: Uint8Array;
  private start: Uint32Array; private adj: Uint32Array;
  private grila: Grila;

  constructor(buf: ArrayBuffer) {
    const g = desfa(buf, 10, 1), { n, m } = g; this.n = n; this.m = m; this.u = g.u; this.v = g.v; this.go = g.go; this.xy = g.xy; this.gp = g.gp; this.len = g.len; this.name = g.name; this.kind = g.oct[0];
    // vecinii fiecărui nod
    const c = new Uint32Array(n + 1);
    for (let e = 0; e < m; e++) { c[this.u[e] + 1]++; c[this.v[e] + 1]++; }
    for (let i = 0; i < n; i++) c[i + 1] += c[i];
    this.start = c.slice(); this.adj = new Uint32Array(2 * m);
    const at = c.slice();
    for (let e = 0; e < m; e++) { this.adj[at[this.u[e]]++] = e; this.adj[at[this.v[e]]++] = e; }
    this.grila = new Grila(this, CELL);
  }
  node(i: number): P { return [this.xy[2 * i] / 2, this.xy[2 * i + 1] / 2]; }
  /** punctele unei străzi, de la u la v */
  geom(e: number): P[] {
    const g: P[] = [this.node(this.u[e])];
    for (let i = this.go[e]; i < this.go[e + 1]; i++) g.push([this.gp[2 * i] / 2, this.gp[2 * i + 1] / 2]);
    g.push(this.node(this.v[e]));
    return g;
  }
  L(e: number) { return this.len[e] / 10; }

  snap(p: P, max = 400): Snap | null {
    const G = this.grila, ci = Math.floor(p[0] / CELL), cj = Math.floor(p[1] / CELL), q = PUNCT; let best: Snap | null = null;
    for (let r = 0; r * CELL <= max + CELL; r++) {
      if (best && best.off < (r - 1) * CELL) break;
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r, pas = r && Math.abs(i - ci) < r ? 2 * r : 1; j <= cj + r; j += pas) {
        const c = G.patrat(i, j); if (c < 0) continue;
        for (let k = G.de[c]; k < G.de[c + 1]; k++) {
          const e = G.st[k]; catre(this, e, p[0], p[1]); if (best && q.off >= best.off) continue;
          best = { e, t: Math.min(1, q.at / Math.max(.01, q.len)), p: [q.x, q.y], off: q.off };
        }
      }
    }
    return best && best.off <= max ? best : null;
  }

  /** Toate străzile aflate la cel mult r metri: o stație de metrou are intrări de jur împrejur. */
  around(p: P, r: number): Snap[] {
    return langa(this, this.grila, p, r).map(s => ({ ...s, off: 0 }));
  }

  /** Distanța de la un punct la toate străzile din jur (Dijkstra). */
  field(from: P, limit = Infinity): Field | null {
    const s = this.snap(from); if (!s) return null;
    const d = new Float32Array(this.n).fill(Infinity), via = new Int32Array(this.n).fill(-1);
    const heap = new Heap(), L = this.L(s.e), { start, adj, u, v, len } = this;
    const put = (x: number, w: number, e: number) => { if (w < d[x] - 1e-3 && w <= limit) { d[x] = w; via[x] = e; heap.push(w, x); } };
    put(u[s.e], s.off + L * s.t, s.e); put(v[s.e], s.off + L * (1 - s.t), s.e);
    while (heap.size) {
      const w = heap.topKey(), x = heap.pop();
      if (w > d[x] + 1e-3) continue;
      for (let i = start[x], z = start[x + 1]; i < z; i++) { const e = adj[i], y = u[e] === x ? v[e] : u[e], t = w + len[e] / 10; if (t < d[y] - 1e-3) put(y, t, e); }
    }
    return { from, snap: s, d, via, lim: limit };
  }

  /** metri de mers de la mai multe puncte (intrările unui loc) la toate nodurile din jur */
  distante(din: Snap[], limit: number): Float32Array {
    const d = new Float32Array(this.n).fill(Infinity), heap = new Heap(), put = (x: number, w: number) => { if (w < d[x] - 1e-3 && w <= limit) { d[x] = w; heap.push(w, x); } };
    for (const s of din) { const L = this.L(s.e); put(this.u[s.e], s.off + L * s.t); put(this.v[s.e], s.off + L * (1 - s.t)); }
    while (heap.size) { const w = heap.topKey(), x = heap.pop(); if (w > d[x] + 1e-3) continue; for (let i = this.start[x]; i < this.start[x + 1]; i++) { const e = this.adj[i]; put(this.u[e] === x ? this.v[e] : this.u[e], w + this.L(e)); } }
    return d;
  }
  /** metri de mers până la un punct deja lipit de stradă */
  reach(f: Field, s: Snap): number {
    const L = this.L(s.e);
    let r = Math.min(f.d[this.u[s.e]] + L * s.t, f.d[this.v[s.e]] + L * (1 - s.t)) + s.off;
    if (s.e === f.snap.e) r = Math.min(r, f.snap.off + Math.abs(s.t - f.snap.t) * L + s.off);
    return Math.max(r, dist(f.from, s.p) * .9);
  }

  /** Traseul complet, cu bucățica de la tine la stradă și de la stradă la destinație. */
  path(f: Field, s: Snap, to: P): Path | null {
    const legs: Leg[] = [], L = this.L(s.e), G = this.geom(s.e);
    const du = f.d[this.u[s.e]] + L * s.t, dv = f.d[this.v[s.e]] + L * (1 - s.t);
    const same = s.e === f.snap.e ? Math.abs(s.t - f.snap.t) * L + f.snap.off : Infinity;
    const add = (g: P[], e: number) => { for (let i = 1; i < g.length; i++) legs.push({ p: g[i], name: this.name[e], kind: this.kind[e] }); };
    const first: P = f.from;
    if (same <= Math.min(du, dv)) {
      legs.push({ p: f.snap.p, name: 0, kind: 9 });
      add(f.snap.t <= s.t ? slice(G, f.snap.t, s.t) : slice(G, s.t, f.snap.t).reverse(), s.e);
    } else {
      if (!isFinite(Math.min(du, dv))) return null;
      let x = du <= dv ? this.u[s.e] : this.v[s.e];
      const chain: number[] = [];
      const end = x;
      while (true) {
        const e = f.via[x], o = this.u[e] === x ? this.v[e] : this.u[e];
        // am ajuns la strada de pornire?
        if (e === f.snap.e) { const w = f.snap.off + this.L(e) * (x === this.u[e] ? f.snap.t : 1 - f.snap.t); if (Math.abs(w - f.d[x]) < .06) break; }
        chain.push(e); x = o;
        if (chain.length > this.m) return null;
      }
      legs.push({ p: f.snap.p, name: 0, kind: 9 });
      const g0 = this.geom(f.snap.e);
      add(x === this.v[f.snap.e] ? slice(g0, f.snap.t, 1) : slice(g0, 0, f.snap.t).reverse(), f.snap.e);
      for (const e of chain.reverse()) { const g = this.geom(e); if (this.u[e] !== x) g.reverse(); add(g, e); x = this.u[e] === x ? this.v[e] : this.u[e]; }
      if (x !== end) return null;
      add(end === this.u[s.e] ? slice(G, 0, s.t) : slice(G, s.t, 1).reverse(), s.e);
    }
    legs.push({ p: to, name: 0, kind: 9 });
    const pts: P[] = [first], names: number[] = [], kinds: number[] = [], cum = [0];
    for (const l of legs) {
      const a = pts[pts.length - 1], w = dist(a, l.p); if (w < .05) continue;
      pts.push(l.p); names.push(l.name); kinds.push(l.kind); cum.push(cum[cum.length - 1] + w);
    }
    return { pts, names, kinds, cum, len: cum[cum.length - 1] };
  }
}

/** cel mai apropiat punct de pe o linie */
export function nearest(g: P[], p: P, a = 0, b = g.length - 1) {
  let best = { off: Infinity, at: 0, p: g[0], i: 0, len: 0 }, acc = 0;
  for (let i = a; i < b; i++) {
    const [x1, y1] = g[i], dx = g[i + 1][0] - x1, dy = g[i + 1][1] - y1, l = Math.hypot(dx, dy);
    const t = l ? Math.max(0, Math.min(1, ((p[0] - x1) * dx + (p[1] - y1) * dy) / (l * l))) : 0;
    const q: P = [x1 + dx * t, y1 + dy * t], o = dist(p, q);
    if (o < best.off) best = { off: o, at: acc + l * t, p: q, i, len: 0 };
    acc += l;
  }
  best.len = acc; return best;
}
export function slice(g: P[], a: number, b: number): P[] {
  let L = 0; for (let i = 0; i + 1 < g.length; i++) L += dist(g[i], g[i + 1]);
  const A = a * L, B = b * L, r: P[] = []; let c = 0;
  for (let i = 0; i + 1 < g.length; i++) {
    const l = dist(g[i], g[i + 1]), at = (s: number): P => { const t = l ? (s - c) / l : 0; return [g[i][0] + (g[i + 1][0] - g[i][0]) * t, g[i][1] + (g[i + 1][1] - g[i][1]) * t]; };
    if (!r.length && A <= c + l) r.push(at(Math.max(A, c)));
    if (r.length) { if (B <= c + l) { r.push(at(Math.max(B, c))); return r; } r.push(g[i + 1]); }
    c += l;
  }
  return r.length > 1 ? r : [g[g.length - 1], g[g.length - 1]];
}

/** coadă de priorități pe tablouri fixe, care cresc la nevoie */
export class Heap {
  private k = new Float64Array(1024); private v = new Int32Array(1024); size = 0;
  topKey() { return this.k[0]; }
  push(key: number, val: number) {
    if (this.size === this.k.length) { const k = new Float64Array(this.size * 2), v = new Int32Array(this.size * 2); k.set(this.k); v.set(this.v); this.k = k; this.v = v; }
    const { k, v } = this; let i = this.size++;
    while (i) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const { k, v } = this, r = v[0], n = --this.size, key = k[n], val = v[n];
    if (n) {
      let i = 0;
      while (true) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= key) break; k[i] = k[c]; v[i] = v[c]; i = c; }
      k[i] = key; v[i] = val;
    }
    return r;
  }
}

/** ce au în comun străzile pentru mers și cele pentru mașină */
export interface Linii { n: number; m: number; u: Uint32Array; v: Uint32Array; go: Uint32Array; xy: Int16Array; gp: Int16Array }
/** Grila de căutare: ce străzi trec prin fiecare pătrat. Două tablouri mari, nu zeci de mii de liste mici: se face de câteva ori mai repede. */
export class Grila {
  de: Uint32Array; st: Uint32Array; private x0 = 0; private y0 = 0; private w = 0; private h = 0;
  constructor(g: Linii, public C: number) {
    const { u, v, go, xy, gp, m } = g; let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const a of [xy, gp]) for (let i = 0; i < a.length; i += 2) { const x = a[i], y = a[i + 1]; if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y; }
    if (!m) { x1 = y1 = x2 = y2 = 0; }
    this.x0 = Math.floor(x1 / 2 / C); this.y0 = Math.floor(y1 / 2 / C); this.w = Math.floor(x2 / 2 / C) - this.x0 + 1; this.h = Math.floor(y2 / 2 / C) - this.y0 + 1;
    const { x0, y0, h } = this, n = this.w * h; let cc = new Uint32Array(m * 3 + 64), ee = new Uint32Array(m * 3 + 64), z = 0; const de = (this.de = new Uint32Array(n + 1));
    for (let e = 0; e < m; e++) {
      let ax = xy[2 * u[e]] / 2, ay = xy[2 * u[e] + 1] / 2; const prim = z, a = go[e], b = go[e + 1]; let ult = -1;
      for (let i = a; i <= b; i++) {
        const bx = (i < b ? gp[2 * i] : xy[2 * v[e]]) / 2, by = (i < b ? gp[2 * i + 1] : xy[2 * v[e] + 1]) / 2, dx = bx - ax, dy = by - ay, s = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / (C / 2)));
        for (let j = 0; j <= s; j++) {
          const c = (Math.floor((ax + (dx * j) / s) / C) - x0) * h + Math.floor((ay + (dy * j) / s) / C) - y0; if (c === ult) continue; ult = c; let q = z - 1; while (q >= prim && cc[q] !== c) q--; if (q >= prim) continue;
          if (z === cc.length) { const c2 = new Uint32Array(z * 2), e2 = new Uint32Array(z * 2); c2.set(cc); e2.set(ee); cc = c2; ee = e2; }
          cc[z] = c; ee[z++] = e; de[c + 1]++;
        }
        ax = bx; ay = by;
      }
    }
    for (let i = 0; i < n; i++) de[i + 1] += de[i];
    const at = de.slice(), st = (this.st = new Uint32Array(z)); for (let i = 0; i < z; i++) st[at[cc[i]]++] = ee[i];
  }
  /** numărul pătratului, sau −1 dacă e în afara hărții */
  patrat(i: number, j: number) { const a = i - this.x0, b = j - this.y0; return a < 0 || b < 0 || a >= this.w || b >= this.h ? -1 : a * this.h + b; }
}
/** rezultatul lui `catre`: se refolosește, ca să nu creeze mii de obiecte la fiecare căutare */
const PUNCT = { off: 0, at: 0, len: 0, x: 0, y: 0 };
/** cel mai apropiat punct de pe strada e, pus în PUNCT */
function catre(g: Linii, e: number, px: number, py: number) {
  const { xy, gp, go } = g, u = g.u[e], v = g.v[e], a = go[e], b = go[e + 1]; let ax = xy[2 * u] / 2, ay = xy[2 * u + 1] / 2, bun = Infinity, acc = 0, at = 0, x = ax, y = ay;
  for (let i = a; i <= b; i++) {
    const bx = (i < b ? gp[2 * i] : xy[2 * v]) / 2, by = (i < b ? gp[2 * i + 1] : xy[2 * v + 1]) / 2, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, l = Math.sqrt(l2), t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
    const qx = ax + dx * t, qy = ay + dy * t, o = (px - qx) * (px - qx) + (py - qy) * (py - qy); if (o < bun) { bun = o; at = acc + l * t; x = qx; y = qy; }
    acc += l; ax = bx; ay = by;
  }
  PUNCT.off = Math.sqrt(bun); PUNCT.at = at; PUNCT.len = acc; PUNCT.x = x; PUNCT.y = y;
}
/** toate străzile aflate la cel mult r metri de un punct */
export function langa(g: Linii, G: Grila, p: P, r: number): Snap[] {
  const out: Snap[] = [], seen = new Set<number>(), q = PUNCT, k = Math.ceil(r / G.C), ci = Math.floor(p[0] / G.C), cj = Math.floor(p[1] / G.C);
  for (let i = ci - k; i <= ci + k; i++) for (let j = cj - k; j <= cj + k; j++) {
    const c = G.patrat(i, j); if (c < 0) continue;
    for (let s = G.de[c]; s < G.de[c + 1]; s++) { const e = G.st[s]; if (seen.has(e)) continue; seen.add(e); catre(g, e, p[0], p[1]); if (q.off <= r) out.push({ e, t: Math.min(1, q.at / Math.max(.01, q.len)), p: [q.x, q.y], off: q.off }); }
  }
  return out;
}
