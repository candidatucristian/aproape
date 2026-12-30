// Cât ajungi pe jos: un contur curat în jurul tău, pentru fiecare minut.
import { PAS, toLL, type Field, type Graf, type P } from './graf';

const C = 34, R = 104; // pasul grilei și cât de departe de stradă mai e „acolo”, în metri
/** contururile (inele exterioare) pentru minutele 1..max; fiecare minut se desenează abia când e cerut */
export interface Contururi { max: number; la(m: number): P[][] }
export function contururi(g: Graf, f: Field, max = 20): Contururi {
  const lim = max * PAS, o = f.from, N = Math.ceil((lim + 260) / C), W = 2 * N + 1, T = new Float32Array(W * W).fill(lim * 2), k = Math.ceil(R / C), R2 = R * R, { u, v, go, xy, gp, m } = g;
  const pune = (x: number, y: number, d: number) => {
    const a = x - o[0], b = y - o[1], ci = Math.round(a / C) + N, cj = Math.round(b / C) + N, i1 = Math.max(0, ci - k), i2 = Math.min(W - 1, ci + k), j2 = Math.min(W - 1, cj + k);
    for (let j = Math.max(0, cj - k); j <= j2; j++) {
      const dy = (j - N) * C - b, y2 = dy * dy; if (y2 > R2) continue;
      for (let i = i1, r = j * W; i <= i2; i++) { const t = T[r + i] - d; if (t <= 0) continue; const dx = (i - N) * C - a, q = dx * dx + y2; if (q <= R2 && q < t * t) T[r + i] = d + Math.sqrt(q); }
    }
  };
  pune(o[0], o[1], 0);
  for (let e = 0; e < m; e++) {
    const a = f.d[u[e]], b = f.d[v[e]]; if (a > lim + R && b > lim + R) continue;
    const L = g.L(e), z = go[e + 1]; let s = 0, ax = xy[2 * u[e]] / 2, ay = xy[2 * u[e] + 1] / 2;
    for (let i = go[e]; i <= z; i++) {
      const bx = (i < z ? gp[2 * i] : xy[2 * v[e]]) / 2, by = (i < z ? gp[2 * i + 1] : xy[2 * v[e] + 1]) / 2, l = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2), n = Math.max(1, Math.ceil(l / 45));
      for (let j = 0; j < n; j++) { const t = j / n, w = s + l * t; pune(ax + (bx - ax) * t, ay + (by - ay) * t, Math.min(a + w, b + Math.max(0, L - w))); }
      s += l; ax = bx; ay = by;
    }
    pune(ax, ay, b);
  }
  // netezire ușoară, ca să nu se vadă pătrățelele
  const S = new Float32Array(T); for (let j = 1; j < W - 1; j++) for (let i = 1; i < W - 1; i++) { const q = j * W + i; S[q] = T[q] * .4 + (T[q - 1] + T[q + 1] + T[q - W] + T[q + W]) * .11 + (T[q - W - 1] + T[q - W + 1] + T[q + W - 1] + T[q + W + 1]) * .04; }
  const gata: P[][][] = [];
  return { max, la: m => { const n = Math.min(max, Math.max(1, m)); return (gata[n] ??= inele(S, W, n * PAS + 40).map(r => neted(r.map(([x, y]) => [(x - N) * C + o[0], (y - N) * C + o[1]] as P)))); } };
}
/** marching squares: doar inelele exterioare; golurile dinăuntru se ignoră */
function inele(S: Float32Array, W: number, v: number): P[][] {
  const urm = new Map<number, [number, P]>(), id = (i: number, j: number, vert: number) => (j * W + i) * 2 + vert;
  const x = (i: number, j: number, i2: number, j2: number): P => { const a = S[j * W + i], b = S[j2 * W + i2], t = (v - a) / (b - a || 1); return [i + (i2 - i) * t, j + (j2 - j) * t]; };
  for (let j = 0; j + 1 < W; j++) for (let i = 0; i + 1 < W; i++) {
    const a = S[j * W + i] < v, b = S[j * W + i + 1] < v, c = S[(j + 1) * W + i + 1] < v, d = S[(j + 1) * W + i] < v, n = +a + 2 * +b + 4 * +c + 8 * +d; if (!n || n === 15) continue;
    const jos: [number, () => P] = [id(i, j, 0), () => x(i, j, i + 1, j)], dr: [number, () => P] = [id(i + 1, j, 1), () => x(i + 1, j, i + 1, j + 1)], sus: [number, () => P] = [id(i, j + 1, 0), () => x(i, j + 1, i + 1, j + 1)], st: [number, () => P] = [id(i, j, 1), () => x(i, j, i, j + 1)];
    const seg = (p: typeof jos, q: typeof jos) => urm.set(p[0], [q[0], p[1]()]); // interiorul rămâne pe stânga
    if (n === 1) seg(jos, st); else if (n === 2) seg(dr, jos); else if (n === 3) seg(dr, st); else if (n === 4) seg(sus, dr); else if (n === 6) seg(sus, jos); else if (n === 7) seg(sus, st);
    else if (n === 8) seg(st, sus); else if (n === 9) seg(jos, sus); else if (n === 11) seg(dr, sus); else if (n === 12) seg(st, dr); else if (n === 13) seg(jos, dr); else if (n === 14) seg(st, jos);
    else if (n === 5) { seg(jos, st); seg(sus, dr); } else { seg(dr, jos); seg(st, sus); }
  }
  const out: P[][] = [];
  while (urm.size) {
    const start = urm.keys().next().value!, r: P[] = []; let k = start;
    while (urm.has(k)) { const [n, p] = urm.get(k)!; urm.delete(k); r.push(p); k = n; }
    let A = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; A += p[0] * q[1] - q[0] * p[1]; }
    if (k === start && A / 2 > 9) out.push(r);
  }
  return out;
}
function neted(r: P[], ori = 2): P[] {
  for (; ori; ori--) r = r.flatMap((p, i) => { const q = r[(i + 1) % r.length]; return [[p[0] * .75 + q[0] * .25, p[1] * .75 + q[1] * .25], [p[0] * .25 + q[0] * .75, p[1] * .25 + q[1] * .75]] as P[]; });
  return [...r, r[0]];
}
const LL = (r: P[]) => r.map(p => { const [a, b] = toLL(p); return [Math.round(a * 1e6) / 1e6, Math.round(b * 1e6) / 1e6] as P; });
/** ce desenăm la raza aleasă: tot ce e în afară (umbrit), marginea și treptele din 5 în 5 minute */
export function zonaDeMers(cont: Contururi, raza: number, [w, s, e, n]: number[]): GeoJSON.Feature[] {
  const M = .06, r = cont.la(raza).map(LL), afara: P[] = [[w - M, s - M], [e + M, s - M], [e + M, n + M], [w - M, n + M], [w - M, s - M]];
  const f: GeoJSON.Feature[] = [{ type: 'Feature', properties: { k: 'afara' }, geometry: { type: 'Polygon', coordinates: [afara, ...r.map(x => [...x].reverse())] } }];
  for (const x of r) f.push({ type: 'Feature', properties: { k: 'margine' }, geometry: { type: 'LineString', coordinates: x } });
  for (let m = 5; m < raza; m += 5) for (const x of cont.la(m)) f.push({ type: 'Feature', properties: { k: 'treapta', t: `${m} min` }, geometry: { type: 'LineString', coordinates: LL(x) } });
  return f;
}
