import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { Graf, dist, minute, nearest, toLL, toM, type P } from '../src/graf';
import { Urmarire, indicatii, metri, punct } from '../src/ghid';

const raw = gunzipSync(readFileSync('public/data/graf.bin.gz'));
const g = new Graf(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
const strazi: string[] = JSON.parse(readFileSync('public/data/strazi.json', 'utf8'));
const BATISTEI: P = [-46.9, 255.1], UNIV: P = [-9, 46];

describe('graful', () => {
  it('merge dus-întors între coordonate', () => { const p: P = [1234.5, -987]; const [a, b] = toLL(p); const q = toM(a, b); expect(dist(p, q)).toBeLessThan(.01); });
  it('toate nodurile sunt legate între ele', () => { const f = g.field(BATISTEI)!; let c = 0; for (const d of f.d) if (isFinite(d)) c++; expect(c).toBe(g.n); });
  it('Batiștei → metrou Universitate: vreo 3 minute', () => { const f = g.field(BATISTEI)!, m = Math.min(...g.around(UNIV, 35).map(s => g.reach(f, s))); expect(m).toBeGreaterThan(200); expect(m).toBeLessThan(290); expect(minute(m)).toBe(3); });
  it('traseul are aceeași lungime ca distanța calculată, din orice colț', () => {
    let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 40; k++) {
      const a: P = [(rnd() - .5) * 9000, (rnd() - .5) * 6000], b: P = [a[0] + (rnd() - .5) * 2500, a[1] + (rnd() - .5) * 2500];
      const f = g.field(a), s = g.snap(b); if (!f || !s) continue;
      const p = g.path(f, s, b)!; expect(p).toBeTruthy();
      expect(Math.abs(p.len - g.reach(f, s))).toBeLessThan(3 + p.len * .02);
      expect(p.len).toBeGreaterThanOrEqual(dist(a, b) - 1);
      expect(dist(p.pts[0], a)).toBe(0); expect(dist(p.pts[p.pts.length - 1], b)).toBeLessThan(.06);
      for (let i = 1; i < p.pts.length; i++) expect(p.cum[i]).toBeGreaterThan(p.cum[i - 1]);
    }
  });
  it('e aceeași distanță în ambele sensuri', () => {
    const a = g.snap([-624, 5])!, b = g.snap([257, -706])!; const x = g.reach(g.field([-624, 5])!, b), y = g.reach(g.field([257, -706])!, a);
    expect(Math.abs(x - y)).toBeLessThan(2);
  });
  it('un punct din afara zonei nu se lipește de nimic', () => expect(g.field([50000, 0])).toBeNull());
});

describe('ghidarea', () => {
  const f = g.field(BATISTEI)!, path = g.path(f, g.snap(UNIV)!, UNIV)!, pasi = indicatii(path, strazi, 'Universitate');
  it('suma pașilor e tot drumul și pașii sunt în ordine', () => {
    for (const to of [[257, -706], [-246, -56], [-2278, 1271], [1500, 900], [-624, 5]] as P[]) {
      const q = g.path(f, g.snap(to)!, to)!, s = indicatii(q, strazi, 'X');
      expect(Math.abs(s.reduce((a, b) => a + b.len, 0) - q.len)).toBeLessThan(.5);
      for (let i = 1; i < s.length; i++) expect(s[i].at).toBeGreaterThan(s[i - 1].at);
    }
  });
  it('spune străzile pe nume', () => { expect(pasi.some(p => /Bălcescu/.test(p.text))).toBe(true); expect(pasi[pasi.length - 1].dir).toBe('sosire'); expect(pasi.length).toBeLessThan(7); });
  it('distanța scade de la început până la „Ai ajuns”', () => {
    const u = new Urmarire(path, pasi); let last = Infinity, done = false;
    for (let s = 0; s <= path.len; s += 4) { const p = punct(path, s); const r = u.update([p[0] + 3, p[1] - 3], 8); expect(r.ramas).toBeLessThan(last + 6); expect(r.pierdut).toBe(false); last = r.ramas; done = r.ajuns; }
    expect(done).toBe(true);
  });
  it('observă când ai luat-o în altă parte, dar nu după o singură citire greșită', () => {
    const u = new Urmarire(path, pasi); u.update(BATISTEI, 8);
    expect(u.update([-46 + 120, 255], 8).pierdut).toBe(false); expect(u.update(BATISTEI, 8).pierdut).toBe(false);
    u.update([90, 300], 8); u.update([100, 305], 8); expect(u.update([110, 310], 8).pierdut).toBe(true);
  });
  it('scrie distanțele pe românește', () => { expect(metri(231)).toBe('230 m'); expect(metri(1175)).toBe('1,2 km'); expect(metri(996)).toBe('1,0 km'); expect(metri(83)).toBe('85 m'); });
  it('nearest găsește capetele', () => expect(nearest([[0, 0], [10, 0]], [12, 0]).p).toEqual([10, 0]));
});
