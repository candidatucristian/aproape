import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Baza, type Loc } from '../src/date';
import { indicatii, type Pas } from '../src/ghid';
import { Graf, dist, nearest, toM, type P, type Path } from '../src/graf';
import { Semne } from '../src/semne';

const D = 'public/data/', j = (n: string) => JSON.parse(readFileSync(D + n, 'utf8')), gz = (n: string) => { const b = gunzipSync(readFileSync(D + n)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const strazi: string[] = j('strazi.json'), g = new Graf(gz('graf.bin.gz')), b = new Baza(g, strazi, j('meta.json'), j('locuri.json'), j('statii.json'), j('repere.json'), j('numere.json'));
const loc = (n: string, p: P, sub = ''): Loc => ({ id: n + p.join(), fel: 'loc', n, sub, tag: '', a: '', tel: '', web: '', pts: [p], linii: [], d: Infinity });
/** 200 m spre nord, apoi la dreapta 200 m */
const L: Path = { pts: [[0, 0], [0, 200], [200, 200]], names: [1, 2], kinds: [0, 0], cum: [0, 200, 400], len: 400 };
const pe = (...x: Loc[]) => new Semne(x, [], []).laCotitura(L, 200, 0);

describe('reperele de la cotituri', () => {
  it('spune magazinul din colț, cu numele scurt', () => expect(pe(loc('Mega Image Batistei', [12, 205], 'su'))?.t).toBe('la Mega Image'));
  it('dacă l-ai depășit deja când cotești, spune „după”', () => expect(pe(loc('Petrom', [10, 168]))?.t).toBe('după benzinăria Petrom'));
  it('tace când e prea departe sau când nu e nimic de văzut', () => { expect(pe(loc('Lidl', [90, 200], 'su'))).toBeNull(); expect(pe(loc('Cabinet Avocat Ionescu', [5, 205]))).toBeNull(); });
  it('nu te trimite la un magazin care are un frate mai devreme pe drum: ai coti prea repede', () => expect(pe(loc('Mega Image', [10, 200], 'su'), loc('Mega Image', [10, 90], 'su'))).toBeNull());
  it('alege ce se vede mai bine, nu ce e mai aproape cu un pas', () => expect(pe(loc('Bar Umbra', [5, 203], 'ba'), loc('Kaufland', [14, 206], 'su'))?.n).toBe('Kaufland'));
  it('pe trasee adevărate: reperul e chiar lângă cotitură și niciunul nu se repetă', () => {
    let seed = 5, cu = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 60; i++) {
      const a: P = [(rnd() - .5) * 6000, (rnd() - .5) * 6000]; if (!b.porneste(a)) continue; const p = b.traseu(b.punct('x', [a[0] + (rnd() - .5) * 2500, a[1] + (rnd() - .5) * 2500], 'x')); if (!p) continue;
      const pasi: Pas[] = b.semne.pune(p, indicatii(p, strazi, '')), vazute = pasi.filter(s => s.semn).map(s => s.semn!.x.id); cu += vazute.length; expect(new Set(vazute).size).toBe(vazute.length);
      for (const s of pasi) if (s.semn && !s.semn.x.mare) { expect(nearest(p.pts, s.semn.p).off).toBeLessThan(62); expect(s.semn.t.length).toBeLessThan(48); }
      for (const s of pasi) if (s.treci) { expect(s.treci.at).toBeGreaterThan(s.at); expect(s.treci.at).toBeLessThan(s.at + s.len); }
    }
    expect(cu).toBeGreaterThan(20);
  });
  it('de la Universitate la Lipscani treci pe lângă clădiri cunoscute, în ordine', () => {
    b.porneste(toM(26.0969, 44.4457)); const p = b.traseu(b.punct('x', toM(26.0986, 44.4318), 'x'))!, d = b.semne.peDrum(p), n = d.map(x => x.x.n); expect(n).toContain('Palatul Suțu'); expect(d.every((x, i) => !i || x.at >= d[i - 1].at)).toBe(true);
  });
});

describe('ecranul de pornire', () => {
  it('numără la fel ca lista întreagă, dar fără să măsoare tot orașul', () => {
    b.porneste([-46.9, 255.1]); const scurt = Object.fromEntries(['re', 'ca', 'su', 'fa', 'm', 'pa'].map(s => [s, b.imprejur(s).filter(x => x.d <= 1600).map(x => x.id)]));
    b.porneste([-46.9, 255.1]); for (const s in scurt) { const l = b.lista(s); expect(scurt[s]).toEqual(l.filter(x => x.d <= 1600).map(x => x.id)); expect(l.length).toBeGreaterThan(0); }
  });
  it('unde nu e nimic la 20 de minute arată totuși cel mai apropiat', () => {
    const p = toM(25.975, 44.36); if (!b.porneste(p)) return; const a = b.imprejur('ma')[0], l = b.lista('ma')[0]; expect(a?.id).toBe(l?.id);
  });
});

describe('grila străzilor', () => {
  it('găsește aceeași cea mai apropiată stradă ca o căutare prin toate', () => {
    let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 12; i++) { const p: P = [(rnd() - .5) * 9000, (rnd() - .5) * 9000], s = g.snap(p); let o = Infinity; for (let e = 0; e < g.m; e++) { const u = g.node(g.u[e]); if (dist(u, p) > 2500) continue; const q = nearest(g.geom(e), p).off; if (q < o) o = q; } if (s) expect(s.off).toBeCloseTo(o, 3); else expect(o).toBeGreaterThan(400); }
  }, 20000);
});

describe('adresele', () => {
  it('sunt curate: fără coduri poștale, fără numele orașului repetat', () => { const a: string[] = j('locuri.json').a; expect(a.filter(x => /\b\d{6}\b/.test(x)).length).toBe(0); expect(a.filter(x => /,\s*Bucure[sș]ti/i.test(x)).length).toBe(0); });
});

describe('căutările recente', () => {
  let cutie: Record<string, string>;
  beforeEach(() => { cutie = {}; vi.stubGlobal('localStorage', { getItem: (k: string) => cutie[k] ?? null, setItem: (k: string, v: string) => { cutie[k] = v; }, removeItem: (k: string) => { delete cutie[k]; } }); vi.resetModules(); });
  it('ultimul e primul, fără dubluri, și se regăsește cu tot cu detalii', async () => {
    const r = await import('../src/recente'), a = b.locuri.find(x => x.sub === 'fa')!, c = b.locuri.find(x => x.sub === 'su')!;
    r.tineMinte(a); r.tineMinte(c); r.tineMinte(a); const l = r.recente(); expect(l.map(x => x.n)).toEqual([a.n, c.n]); expect(r.regaseste(b, l[0]).id).toBe(a.id); r.uitaRecente(); expect(r.recente()).toEqual([]);
  });
});
