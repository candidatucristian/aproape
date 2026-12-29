// Graful pietonal: aici se calculează, direct pe telefon, distanțele și traseele.
// Coordonatele sunt în metri față de Piața Universității (x spre est, y spre nord).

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
  private cells = new Map<number, number[]>();

  constructor(buf: ArrayBuffer) {
    const h = new Uint32Array(buf, 0, 4);
    if (h[0] !== 0x41505232) throw new Error('graf necunoscut');
    const n = (this.n = h[1]), m = (this.m = h[2]), k = h[3];
    let o = 16;
    const take = (bytes: number) => { const a = o; o += bytes; return a; };
    this.u = new Uint32Array(buf, take(m * 4), m);
    this.v = new Uint32Array(buf, take(m * 4), m);
    this.go = new Uint32Array(buf, take((m + 1) * 4), m + 1);
    this.xy = new Int16Array(buf, take(n * 4), n * 2);
    this.gp = new Int16Array(buf, take(k * 4), k * 2);
    this.len = new Uint16Array(buf, take(m * 2), m);
    this.name = new Uint16Array(buf, take(m * 2), m);
    this.kind = new Uint8Array(buf, take(m), m);
    // vecinii fiecărui nod
    const c = new Uint32Array(n + 1);
    for (let e = 0; e < m; e++) { c[this.u[e] + 1]++; c[this.v[e] + 1]++; }
    for (let i = 0; i < n; i++) c[i + 1] += c[i];
    this.start = c.slice(); this.adj = new Uint32Array(2 * m);
    const at = c.slice();
    for (let e = 0; e < m; e++) { this.adj[at[this.u[e]]++] = e; this.adj[at[this.v[e]]++] = e; }
    // grilă pentru „cea mai apropiată stradă”
    for (let e = 0; e < m; e++) {
      const g = this.geom(e), seen = new Set<number>();
      for (let i = 0; i + 1 < g.length; i++) {
        const s = Math.max(1, Math.ceil(dist(g[i], g[i + 1]) / (CELL / 2)));
        for (let j = 0; j <= s; j++) seen.add(this.key(Math.floor((g[i][0] + (g[i + 1][0] - g[i][0]) * j / s) / CELL), Math.floor((g[i][1] + (g[i + 1][1] - g[i][1]) * j / s) / CELL)));
      }
      for (const q of seen) { const a = this.cells.get(q); if (a) a.push(e); else this.cells.set(q, [e]); }
    }
  }
  private key(i: number, j: number) { return (i + 4096) * 8192 + (j + 4096); }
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
    const ci = Math.floor(p[0] / CELL), cj = Math.floor(p[1] / CELL);
    let best: Snap | null = null;
    for (let r = 0; r * CELL <= max + CELL; r++) {
      if (best && best.off < (r - 1) * CELL) break;
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
        for (const e of this.cells.get(this.key(i, j)) ?? []) {
          const q = nearest(this.geom(e), p);
          if (!best || q.off < best.off) best = { e, t: Math.min(1, q.at / Math.max(.01, q.len)), p: q.p, off: q.off };
        }
      }
    }
    return best && best.off <= max ? best : null;
  }

  /** Toate străzile aflate la cel mult r metri: o stație de metrou are intrări de jur împrejur. */
  around(p: P, r: number): Snap[] {
    const out: Snap[] = [], seen = new Set<number>(), k = Math.ceil(r / CELL), ci = Math.floor(p[0] / CELL), cj = Math.floor(p[1] / CELL);
    for (let i = ci - k; i <= ci + k; i++) for (let j = cj - k; j <= cj + k; j++) for (const e of this.cells.get(this.key(i, j)) ?? []) {
      if (seen.has(e)) continue; seen.add(e);
      const q = nearest(this.geom(e), p); if (q.off > r) continue;
      out.push({ e, t: Math.min(1, q.at / Math.max(.01, q.len)), p: q.p, off: 0 });
    }
    return out;
  }

  /** Distanța de la un punct la toate străzile din jur (Dijkstra). */
  field(from: P, limit = Infinity): Field | null {
    const s = this.snap(from); if (!s) return null;
    const d = new Float32Array(this.n).fill(Infinity), via = new Int32Array(this.n).fill(-1);
    const heap = new Heap(), L = this.L(s.e);
    const put = (x: number, w: number, e: number) => { if (w < d[x] - 1e-3 && w <= limit) { d[x] = w; via[x] = e; heap.push(w, x); } };
    put(this.u[s.e], s.off + L * s.t, s.e); put(this.v[s.e], s.off + L * (1 - s.t), s.e);
    while (heap.size) {
      const w = heap.topKey(), x = heap.pop();
      if (w > d[x] + 1e-3) continue;
      for (let i = this.start[x]; i < this.start[x + 1]; i++) {
        const e = this.adj[i]; put(this.u[e] === x ? this.v[e] : this.u[e], w + this.L(e), e);
      }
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

export class Heap {
  private k: number[] = []; private v: number[] = [];
  get size() { return this.k.length; }
  topKey() { return this.k[0]; }
  push(key: number, val: number) {
    const { k, v } = this; let i = k.length; k.push(key); v.push(val);
    while (i) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const { k, v } = this, r = v[0], key = k.pop()!, val = v.pop()!, n = k.length;
    if (n) {
      let i = 0;
      while (true) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= key) break; k[i] = k[c]; v[i] = v[c]; i = c; }
      k[i] = key; v[i] = val;
    }
    return r;
  }
}
