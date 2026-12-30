import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Baza } from '../src/date';
import { Graf, dist, toM } from '../src/graf';
import { Auto } from '../src/masina';
import { CU, Traseul, alesDin, felDin, pornire } from '../src/planul';
import { Transport } from '../src/transport';

const D = 'public/data/', j = (n: string) => JSON.parse(readFileSync(D + n, 'utf8')), gz = (n: string) => { const b = gunzipSync(readFileSync(D + n)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const g = new Graf(gz('graf.bin.gz')), b = new Baza(g, j('strazi.json'), j('meta.json'), j('locuri.json'), j('statii.json'), j('repere.json'), j('numere.json')), linii = j('linii.json'); b.auto = new Auto(gz('auto.bin.gz')); b.tr = new Transport(linii, g);
const UNIV = toM(26.1025, 44.4353), RAHOVA = toM(26.05, 44.412), OBOR = toM(26.1245, 44.4497), CISMIGIU = toM(26.092, 44.436), TITAN = toM(26.16, 44.42), DT = toM(26.0315, 44.4203);
const loc = (p: [number, number], n = 'x') => b.punct('t' + p.join(), p, n);
beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-29T17:30:00') }); return () => vi.useRealTimers(); });

describe('de unde, până unde', () => {
  it('fiecare mod folosește doar ce i-ai cerut, iar „orice” e cel puțin la fel de rapid', () => {
    for (const [a, c] of [[UNIV, OBOR], [DT, OBOR], [TITAN, UNIV]]) {
      const T = new Traseul(b, a, loc(c)), orice = T.min('')!;
      for (const m of ['b', 't', 'm'] as const) { for (const v of T.calatorii(m)) for (const e of v.linii) expect(m === 'b' ? ['b', 'o'] : [m]).toContain(e.l.f); const x = T.min(m); if (x !== null) expect(x).toBeGreaterThanOrEqual(orice - .01); }
      for (const m of CU) { const x = T.min(m); if (x !== null) expect(x).toBeGreaterThan(0); }
    }
  });
  it('385 din Rahova până la Piața Unirii: urci unde trebuie, cobori unde trebuie', () => {
    const c = new Traseul(b, RAHOVA, loc(UNIV)).calatorii('b').find(v => v.linii[0].l.n === '385')!; expect(c).toBeTruthy();
    const e = c.linii[0], v = linii.l.find((l: any) => l.n === '385').v.map((v: any) => v.s.map((i: number) => linii.st[i][0] as string)) as string[][];
    expect(v.some(s => { const i = s.indexOf(e.de), k = s.indexOf(e.la, i + 1); return i >= 0 && k > i && k - i === e.st.length - 1; })).toBe(true);
  });
  it('pornește din punctul ales fără să mute locul în care ești', () => {
    b.porneste(UNIV); const T = new Traseul(b, RAHOVA, loc(OBOR)); expect(dist(T.jos!.pts[0], RAHOVA)).toBeLessThan(160); expect(b.field!.from).toEqual(UNIV);
    const x = loc(CISMIGIU); expect(new Traseul(b, UNIV, x).jos!.len).toBeCloseTo(b.traseu(x)!.len, 0);
  });
  it('același loc la ambele capete', () => { expect(new Traseul(b, UNIV, loc(UNIV)).aici).toBe(true); expect(new Traseul(b, UNIV, loc(OBOR)).aici).toBe(false); });
  it('dintr-un loc cu mai multe intrări pleci pe cea dinspre destinație', () => { const x = { ...loc(UNIV), pts: [DT, UNIV, TITAN] }; expect(pornire(x, loc(OBOR))).toBe(UNIV); expect(pornire(x, null)).toBe(DT); });
  it('moduri', () => { expect(felDin('jos')).toBe('jos'); expect(felDin('t')).toBe('tr'); expect(alesDin('auto')).toBe(''); expect(alesDin('m')).toBe('m'); });
});

describe('cea mai apropiată stație', () => {
  it('chiar e cea mai apropiată pe jos, dintre toate de felul ei', () => {
    for (const p of [UNIV, RAHOVA, TITAN, DT]) { const T = new Traseul(b, p, loc(OBOR)), f = g.field(p)!; for (const m of ['t', 'm'] as const) {
      const s = T.statie(m)!; let min = Infinity; for (const x of b.statii) if (x.mod === m) for (const q of b.snaps(x)) min = Math.min(min, g.reach(f, q)); expect(s.m).toBeLessThan(min + 25); } }
  });
  it('spune ce linii pleacă, încotro și care te duc direct', () => {
    const s = new Traseul(b, UNIV, loc(CISMIGIU)).statie('b')!; expect(s.n).toBe('Universitate'); const l = s.linii.find(x => x.l.n === '61')!; expect(l.pana!.la).toBe('Grădina Cișmigiu'); expect(l.pana!.m).toBeLessThan(800); expect(l.spre.length).toBeGreaterThan(0);
    const k = s.linii.findIndex(x => !x.pana); expect(s.linii.slice(k).every(x => !x.pana)).toBe(true); expect(s.linii.some(x => /^N\d/.test(x.l.n))).toBe(false);
  });
  it('noaptea arată liniile de noapte, iar tramvaiul spune că nu circulă', () => {
    vi.setSystemTime(new Date('2026-12-29T03:10:00')); const T = new Traseul(b, UNIV, loc(OBOR)); expect(T.min('t')).toBeNull(); expect(T.statie('t')!.linii.every(x => x.interval === Infinity)).toBe(true); expect(T.statie('b')!.linii.filter(x => /^N/.test(x.l.n)).length).toBeGreaterThan(5); vi.setSystemTime(new Date('2026-12-29T17:30:00'));
  });
  it('nu arată de două ori același drum cu altă linie', () => { const c = new Traseul(b, UNIV, loc(CISMIGIU)).calatorii('b'); expect(c.length).toBe(1); expect(c[0].linii[0].alte.map(x => x.n)).toContain('69'); });
});
