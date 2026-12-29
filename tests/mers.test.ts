import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Baza } from '../src/date';
import { durata } from '../src/ghid';
import { Graf, dist, toM, type P } from '../src/graf';
import { directie } from '../src/loc';
import { Auto, indicatiiAuto, secRamase } from '../src/masina';
import { Transport, type EtLinie } from '../src/transport';

const D = 'public/data/', j = (n: string) => JSON.parse(readFileSync(D + n, 'utf8')), gz = (n: string) => { const b = gunzipSync(readFileSync(D + n)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const strazi: string[] = j('strazi.json'), g = new Graf(gz('graf.bin.gz')), auto = new Auto(gz('auto.bin.gz'));
const b = new Baza(g, strazi, j('meta.json'), j('locuri.json'), j('statii.json'), j('repere.json'), j('numere.json')), tr = new Transport(j('linii.json'), g);
const DT = toM(26.0315, 44.4203), OBOR = toM(26.1245, 44.4497), BERCENI = toM(26.119, 44.389), UNIV = toM(26.1025, 44.4353), MARTI = new Date('2026-12-29T17:30:00');

describe('mașina', () => {
  it('Drumul Taberei → Obor: un drum legat, cu minute credibile', () => {
    const d = auto.traseu(DT, [OBOR])!; expect(d.len).toBeGreaterThan(8000); expect(d.len).toBeLessThan(14000);
    const min = d.sec[d.sec.length - 1] / 60; expect(min).toBeGreaterThan(14); expect(min).toBeLessThan(45);
    for (let i = 1; i < d.sec.length; i++) expect(d.sec[i]).toBeGreaterThanOrEqual(d.sec[i - 1]);
    expect(dist(d.pts[d.pts.length - 1], OBOR)).toBeLessThan(250); expect(secRamase(d, 0)).toBeCloseTo(d.sec[d.sec.length - 1], 0); expect(secRamase(d, d.len)).toBeLessThan(1);
  });
  it('nu e niciodată mai scurt decât linia dreaptă și ține sensurile unice: dus și întors diferă pe undeva', () => {
    let seed = 11, dif = 0, n = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 25; k++) {
      const a: P = [(rnd() - .5) * 9000, (rnd() - .5) * 9000], c: P = [(rnd() - .5) * 9000, (rnd() - .5) * 9000], x = auto.traseu(a, [c]), y = auto.traseu(c, [a]); if (!x || !y) continue; n++;
      expect(x.len).toBeGreaterThan(dist(x.pts[0], x.pts[x.pts.length - 1]) - 2); if (Math.abs(x.len - y.len) > 20) dif++;
    }
    expect(n).toBeGreaterThan(20); expect(dif).toBeGreaterThan(5);
  });
  it('indicațiile sunt în ordine și se termină la destinație', () => { const p = indicatiiAuto(auto.traseu(DT, [OBOR])!, strazi, 'Ai ajuns'); for (let i = 1; i < p.length; i++) expect(p[i].at).toBeGreaterThanOrEqual(p[i - 1].at); expect(p[p.length - 1].dir).toBe('sosire'); expect(p.length).toBeGreaterThan(4); });
});

describe('transportul în comun', () => {
  const cauta = (de: P, la: P, cand = MARTI, ales: '' | 'm' | 't' | 'b' = '') => { b.porneste(de); return tr.cauta(b, b.field!, b.punct('x', la), cand, ales); };
  it('Berceni → Universitate: metroul M2, mai repede decât pe jos', () => {
    const r = cauta(BERCENI, UNIV); expect(r.length).toBeGreaterThan(0); expect(r[0].linii.map(l => l.l.n)).toContain('M2'); expect(r[0].min).toBeLessThan(45); expect(b.traseu(b.punct('x', UNIV))!.len / 80).toBeGreaterThan(r[0].min);
  });
  it('filtrele țin doar ce ai ales', () => { for (const f of ['m', 't', 'b'] as const) for (const c of cauta(DT, OBOR, MARTI, f)) for (const l of c.linii) expect(f === 'b' ? ['b', 'o'] : [f]).toContain(l.l.f); });
  it('bucățile sunt legate una de alta și minutele se adună', () => {
    const perechi: [P, P][] = [[DT, OBOR], [BERCENI, UNIV], [toM(26.018, 44.434), toM(26.113, 44.478)], [BERCENI, OBOR], [toM(26.045, 44.49), toM(26.16, 44.42)]]; let schimburi = 0;
    for (const c of perechi.flatMap(([x, y]) => [...cauta(x, y), ...cauta(x, y, MARTI, 'm')])) {
      schimburi += +c.et.some((e, i) => i > 0 && e.fel === 'linie' && c.et[i - 1].fel === 'linie');
      for (let i = 1; i < c.et.length; i++) expect(dist(c.et[i - 1].path.pts.at(-1)!, c.et[i].path.pts[0])).toBeLessThan(260);
      const s = c.et.reduce((t, e) => t + e.min + (e.fel === 'linie' ? e.asteapta : 0), 0); expect(Math.abs(s - c.min)).toBeLessThan(.2);
      for (const e of c.linii as EtLinie[]) { expect(e.st.length).toBe(e.at.length); expect(e.tm.length).toBe(e.at.length); expect(e.st[0]).toBe(e.de); expect(e.st.at(-1)).toBe(e.la); for (let i = 1; i < e.at.length; i++) { expect(e.at[i]).toBeGreaterThanOrEqual(e.at[i - 1]); expect(e.tm[i]).toBeGreaterThanOrEqual(e.tm[i - 1]); } }
    }
    expect(schimburi).toBeGreaterThan(0); // măcar o schimbare în aceeași stație de metrou
  });
  it('noaptea nu trimite la metrou', () => { for (const c of cauta(DT, UNIV, new Date('2026-12-30T03:10:00'))) for (const l of c.linii) expect(l.l.f).not.toBe('m'); });
});

describe('adresele', () => {
  it('găsește strada și numărul', () => { b.porneste(UNIV); const r = b.cauta('popa nan 45'); expect(r[0].n).toMatch(/Popa Nan 45/); expect(dist(r[0].pts[0], toM(26.1245, 44.4364))).toBeLessThan(600); });
  it('merge și fără diacritice, și cu prescurtări', () => { expect(b.cauta('bd iuliu maniu')[0]?.n).toMatch(/Iuliu Maniu/); expect(b.cauta('sos pantelimon').some(x => /Pantelimon/.test(x.n))).toBe(true); });
  it('un punct salvat are drum și minute', () => { b.porneste(UNIV); const x = b.punct('fa', DT, 'Acasă'); expect(x.n).toBe('Acasă'); expect(b.traseu(x)!.len).toBeGreaterThan(5000); });
  it('durata se citește ușor', () => { expect(durata(37)).toBe('37 min'); expect(durata(100)).toBe('1 h 40 min'); });
});

describe('locurile salvate', () => {
  let m: Record<string, string>; beforeEach(() => { m = {}; vi.stubGlobal('localStorage', { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = v; } }); });
  it('Acasă e una singură și stă prima; prietenii pot fi mulți', async () => {
    const S = await import('../src/salvate'); let a = S.nou([], 'alt', 'Andrei', [100, 200], ''); a = S.nou(a, 'acasa', '', [0, 0], 'x'); a = S.nou(a, 'alt', 'Mama', [5, 5], ''); a = S.nou(a, 'acasa', '', [900, 900], 'y');
    expect(a.map(s => s.n)).toEqual(['Acasă', 'Andrei', 'Mama']); expect(dist(S.poz(a[0]), [900, 900])).toBeLessThan(.2); expect(S.scrie(a)).toBe(true); expect(S.citeste()).toEqual(a);
  });
  it('o memorie stricată nu blochează aplicația', async () => { const S = await import('../src/salvate'); m['aproape.salvate'] = '{stricat'; expect(S.citeste()).toEqual([]); m['aproape.salvate'] = '[{"id":1},null,{"id":"a","fel":"alt","n":"B","ll":[26,"x"]}]'; expect(S.citeste()).toEqual([]); });
});

describe('busola', () => {
  it('ținut orizontal: marginea de sus', () => { expect(directie(0, 0, 0)).toBe(0); expect(directie(270, 0, 0)).toBe(90); expect(directie(90, 10, 5)).toBe(270); });
  it('ținut în picioare: încotro privești', () => { expect(directie(0, 90, 0)).toBeCloseTo(0, 5); expect(directie(270, 80, 0)).toBeCloseTo(90, 5); expect(directie(180, 60, 0)).toBeCloseTo(180, 5); });
});
