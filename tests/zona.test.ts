import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { Graf, dist, minute, type P } from '../src/graf';
import { contururi, zonaDeMers } from '../src/zona';
import MINI from '../src/mini.json';

const raw = gunzipSync(readFileSync('public/data/graf.bin.gz')), g = new Graf(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
const V = JSON.parse(readFileSync('public/data/repere.json', 'utf8')), zona = JSON.parse(readFileSync('public/data/meta.json', 'utf8')).zona;
const inauntru = (p: P, r: P[]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > p[1] !== r[j][1] > p[1] && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

describe('zona de mers', () => {
  for (const [n, o] of [['Batiștei', [-46.9, 255.1]], ['Obor', [2000, 1450]], ['la marginea zonei', [-6400, -1900]]] as [string, P][]) it(`conturul de 10 minute cuprinde străzile la care ajungi (${n})`, () => {
    const f = g.field(o)!, c = contururi(g, f), r = c.la(10); expect(c.max).toBe(20); expect(r.length).toBeGreaterThan(0);
    let in_ = 0, ok = 0, out = 0, bine = 0;
    for (let i = 0; i < g.n; i += 3) { const p = g.node(i), d = f.d[i], y = r.some(x => inauntru(p, x)); if (d < 760) { in_++; ok += +y; } else if (d > 1000 && d < 2000) { out++; bine += +!y; } }
    expect(ok / in_).toBeGreaterThan(.985); expect(bine / out).toBeGreaterThan(.97); expect(r.some(x => inauntru(o, x))).toBe(true);
  });
  it('conturul mai mare îl cuprinde pe cel mic', () => { const c = contururi(g, g.field([-46.9, 255.1])!); for (const p of c.la(5)[0]) expect(c.la(10).some(x => inauntru(p, x))).toBe(true); });
  it('desenează umbra din jur, marginea și treptele', () => { const c = contururi(g, g.field([-46.9, 255.1])!), k = zonaDeMers(c, 12, zona).map(x => x.properties!.k); expect(k[0]).toBe('afara'); expect(k).toContain('margine'); expect(k.filter(x => x === 'treapta').length).toBeGreaterThanOrEqual(2); });
});

describe('locurile faimoase', () => {
  it('au toate nume, descriere și poză', () => { for (const x of V.locuri) { expect(x.n.length).toBeGreaterThan(3); expect(x.t.length).toBeGreaterThan(12); expect(MINI.chei).toContain(x.z ?? x.k); expect(['mo', 'mz', 'bi', 'pr']).toContain(x.c); } expect(V.locuri.length).toBeGreaterThan(40); });
  it('categoriile au poză', () => { for (const k of ['rest', 'mag', 'tra', 'far', 'ban', 'ben']) expect(MINI.chei).toContain('c-' + k); expect(MINI.chei).toContain('ateneu'); });
  it('la fiecare se ajunge pe jos, aproape de intrare', () => { const f = g.field([-46.9, 255.1])!; for (const x of V.locuri) { const s = x.i.map((p: P) => g.snap(p)).filter(Boolean); expect(s.length, x.n).toBeGreaterThan(0); const b = s.reduce((a: any, q: any) => (g.reach(f, q) < g.reach(f, a) ? q : a)); expect(isFinite(g.reach(f, b)), x.n).toBe(true); expect(b.off, x.n).toBeLessThan(75); } });
  it('distanțele au sens', () => { const f = g.field([-46.9, 255.1])!, la = (k: string) => { const x = V.locuri.find((q: any) => q.k === k); return minute(Math.min(...x.i.map((p: P) => g.reach(f, g.snap(p)!)))); }; expect(la('ateneu')).toBeLessThan(12); expect(la('tnb')).toBeLessThan(6); expect(la('parlament')).toBeGreaterThan(18); expect(la('arena')).toBeGreaterThan(40); });
  it('nu sunt puse de două ori', () => { for (const a of V.locuri) for (const b of V.locuri) if (a !== b) { expect(a.n).not.toBe(b.n); expect(dist(a.p, b.p)).toBeGreaterThan(20); } });
});
