// Indicațiile („la stânga pe…”) și urmărirea poziției pe traseu.
import { dist, nearest, type P, type Path } from './graf';
import type { Semn } from './semne';

export type Dir = 'inainte' | 'stanga' | 'dreapta' | 'usor-stanga' | 'usor-dreapta' | 'intoarce' | 'giratoriu' | 'sosire';
export interface Pas { at: number; len: number; dir: Dir; street: string; text: string; /** ce vezi la cotitură */ semn?: Semn; /** pe lângă ce treci până la pasul următor */ treci?: { at: number; n: string } }

export const scurt = (s: string) => s.replace(/^Bulevardul /, 'Bd. ').replace(/^Strada /, 'Str. ').replace(/^Șoseaua /, 'Șos. ').replace(/^Intrarea /, 'Intr. ');
/** „Bd. Ion C. Brătianu” și „Bd. Ion Constantin Brătianu” sunt aceeași stradă */
export const cheie = (s: string) => { const w = s.split(' '); return s && w[0] + ' ' + w[w.length - 1]; };
const ang = (a: P, b: P, c: P) => { let d = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return (d * 180) / Math.PI; };

/** Douglas-Peucker: indicii care contează */
function corners(p: P[], tol: number): number[] {
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1;
  const st: [number, number][] = [[0, p.length - 1]];
  while (st.length) {
    const [a, b] = st.pop()!; let w = tol, k = -1;
    for (let i = a + 1; i < b; i++) { const o = nearest([p[a], p[b]], p[i]).off; if (o > w) { w = o; k = i; } }
    if (k > 0) { keep[k] = 1; st.push([a, k], [k, b]); }
  }
  return [...keep.keys()].filter(i => keep[i]);
}

export function indicatii(path: Path, strazi: string[], dest: string): Pas[] {
  const { pts, cum, names, kinds, len } = path;
  const c = corners(pts, 5);
  // colțurile foarte apropiate (traversări, borduri) se judecă împreună
  const turns: { at: number; a: number }[] = [];
  for (let i = 1; i < c.length - 1; i++) {
    const a = ang(pts[c[i - 1]], pts[c[i]], pts[c[i + 1]]), at = cum[c[i]], last = turns[turns.length - 1];
    if (last && at - last.at < 13) { last.a += a; continue; }
    turns.push({ at, a });
  }
  let real: { at: number; a: number; trav?: boolean }[] = turns.filter(t => Math.abs(t.a) >= 33 && t.at > 4 && len - t.at > 6);
  // stânga-dreapta la câțiva pași: ori treci strada, ori nu merită spus
  for (let i = 0; i + 1 < real.length; i++) {
    const [p, q] = [real[i], real[i + 1]], l = q.at - p.at;
    if (l > 45 || Math.abs(p.a + q.a) > 38 || p.a * q.a > 0) continue;
    const zebra = kinds.some((k, j) => k === 3 && cum[j + 1] > p.at && cum[j] < q.at);
    if (zebra) { p.trav = true; real.splice(i + 1, 1); } else if (l < 18) { real.splice(i, 2); i--; }
  }
  /** numele străzilor între doi metri, fără bucățile mici sau fără nume */
  const runs = (from: number, to: number) => {
    const r: { n: number; at: number; l: number }[] = [];
    for (let i = 0; i < names.length; i++) {
      const l = Math.min(to, cum[i + 1]) - Math.max(from, cum[i]); if (l <= 0) continue;
      const last = r[r.length - 1]; if (last && (last.n === names[i] || !names[i])) last.l += l; else if (names[i]) r.push({ n: names[i], at: Math.max(from, cum[i]), l });
    }
    const o: typeof r = [];
    for (const x of r) { const last = o[o.length - 1]; if (last && cheie(strazi[last.n]) === cheie(strazi[x.n])) last.l += x.l; else if (x.l >= Math.min(30, (to - from) * .4)) o.push({ ...x }); }
    return o;
  };
  const stairs = (from: number, to: number) => names.some((_, i) => kinds[i] === 2 && cum[i] >= from - 2 && cum[i] < Math.min(to, from + 15));
  const out: Pas[] = [], cut = [0, ...real.map(t => t.at), len];
  for (let i = 0; i + 1 < cut.length; i++) {
    const from = cut[i], to = cut[i + 1], r = runs(from, to), own = r[0] && r[0].at - from < 45 ? strazi[r[0].n] : '';
    const pe = own ? ` pe ${scurt(own)}` : stairs(from, to) ? ' pe scări' : '';
    if (!i) out.push({ at: 0, len: to, dir: 'inainte', street: own, text: `Înainte${pe}` });
    else {
      const { a, trav } = real[i - 1], l = a > 0, m = Math.abs(a), prev = out[out.length - 1];
      // strada doar se curbează
      if (m < 58 && own && cheie(own) === cheie(prev.street) && !trav) { prev.len = to - prev.at; continue; }
      const dir: Dir = m > 155 ? 'intoarce' : m < 58 ? (l ? 'usor-stanga' : 'usor-dreapta') : l ? 'stanga' : 'dreapta';
      // destinația e peste drum: mergi până la trecere și te întorci pe partea cealaltă
      const peste = dir === 'intoarce' && kinds.some((k, j) => k === 3 && cum[j + 1] > from - 6 && cum[j] < from + 14);
      if (peste) { out.push({ at: from, len: to - from, dir, street: own, text: `Traversează și mergi înapoi${pe}` }); } else out.push({ at: from, len: to - from, dir, street: own, text: trav ? 'Traversează strada' : (dir === 'intoarce' ? 'Întoarce-te' : m < 58 ? (l ? 'Ușor la stânga' : 'Ușor la dreapta') : l ? 'La stânga' : 'La dreapta') + pe });
    }
    for (const x of r.slice(own ? 1 : 0)) if (x.l > 70 && x.at - from > 30 && to - x.at > 40) {
      const last = out[out.length - 1]; if (cheie(strazi[x.n]) === cheie(last.street)) continue;
      last.len = x.at - last.at; out.push({ at: x.at, len: to - x.at, dir: 'inainte', street: strazi[x.n], text: `Continuă pe ${scurt(strazi[x.n])}` });
    }
  }
  out.push({ at: len, len: 0, dir: 'sosire', street: '', text: dest });
  return out;
}

export interface Stare { along: number; ramas: number; p: P; off: number; pas: Pas; panaLa: number; curs: number; pierdut: boolean; ajuns: boolean }

/** Ține minte unde ești pe traseu, de la o citire GPS la alta. */
export class Urmarire {
  along = 0; private rau = 0;
  /** cu mașina totul e mai larg: citiri mai rare, străzi mai late, oprești mai departe */
  constructor(public path: Path, public pasi: Pas[], private auto = false) {}
  update(p: P, acc = 10): Stare {
    const { pts, cum, len } = this.path;
    // caut întâi în jurul locului unde eram, ca să nu sar pe o stradă paralelă
    let lo = 0, hi = pts.length - 1;
    while (lo < pts.length - 2 && cum[lo + 1] < this.along - (this.auto ? 80 : 40)) lo++;
    while (hi > lo + 1 && cum[hi - 1] > this.along + (this.auto ? 500 : 160)) hi--;
    let q = nearest(pts, p, lo, hi), base = cum[lo];
    if (q.off > 30 + acc / 2) { const all = nearest(pts, p); if (all.off < q.off - 15) { q = all; base = 0; } }
    this.along = base + q.at;
    const lim = (this.auto ? 38 : 28) + Math.min(acc, 60) / 2;
    this.rau = q.off > lim ? this.rau + 1 : 0;
    const ramas = Math.max(0, len - this.along), end = pts[pts.length - 1];
    const pas = this.pasi.find(s => s.at > this.along + 3) ?? this.pasi[this.pasi.length - 1];
    return { along: this.along, ramas, p: q.p, off: q.off, pas, panaLa: Math.max(0, pas.at - this.along), curs: this.curs(), pierdut: this.rau >= 3, ajuns: this.auto ? ramas < 25 : ramas < 12 || (dist(p, end) < 14 && ramas < 40) };
  }
  /** direcția traseului (grade, 0 = nord), privind puțin înainte */
  curs(): number { const a = punct(this.path, this.along), b = punct(this.path, Math.min(this.path.len, this.along + 16)); const c = dist(a, b) < 1 ? punct(this.path, Math.max(0, this.along - 10)) : a; return (Math.atan2(b[0] - c[0], b[1] - c[1]) * 180) / Math.PI; }
}
export function punct(path: Path, s: number): P {
  const { pts, cum } = path; let i = 0; while (i < cum.length - 2 && cum[i + 1] < s) i++;
  const l = cum[i + 1] - cum[i], t = l ? Math.max(0, Math.min(1, (s - cum[i]) / l)) : 0;
  return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
}
/** bucata de traseu dintre doi metri */
export function bucata(path: Path, a: number, b: number): P[] {
  return [punct(path, a), ...path.pts.filter((_, i) => path.cum[i] > a + .01 && path.cum[i] < b - .01), punct(path, b)];
}

/** 12 min, 1 h 40 min; 230 m, 1,2 km */
export const durata = (min: number) => { const m = Math.max(1, Math.round(min)); return m < 90 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
export const metri = (m: number) => m < 995 ? `${m < 100 ? Math.round(m / 5) * 5 : Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
