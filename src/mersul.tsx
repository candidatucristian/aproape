// Ce vezi cât mergi: cardul mic de sus cu următoarea mișcare și, jos, cât mai ai.
import type { ComponentChildren } from 'preact';
import { durata, metri, scurt, type Pas, type Stare, type Urmarire } from './ghid';
import type { P, Path } from './graf';
import type { Loc } from './date';
import { Ico, Inchide, Sageata } from './icoane';
import { Simulare } from './loc';
import type { DrumAuto } from './masina';
import { Apare, Ecranul, SARE, coboara, urca } from './misca';
import { ICO, ICOV, VEH, culLinie, statii, type Fel } from './mod';
import type { Ales, Calatorie } from './transport';

/** ce se întâmplă acum pe drum; la transport, i = a câta bucată și faza = aștepți sau ești în vehicul */
export interface Mersul { u: Urmarire; path: Path; x: Loc; total: number; t0: number; sim: boolean; vis: number; bear: number; raw: P; off: number; fel: Fel; auto?: DrumAuto; cal?: Calatorie; i: number; faza: '' | 'astept' | 'in'; urcat: number; de: P | null; /** de unde ai plecat, ca să te poți întoarce */ plec: P; /** clădirile cunoscute pe lângă care ai trecut */ vazute: Loc[]; /** doar cu ce transport ai vrut să mergi */ ales: Ales }
export const ora = (peste = 0) => new Date(Date.now() + peste * 60000).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
const mic = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
/** săgeata spune deja încotro, așa că pe card rămâne loc pentru numele străzii */
const peScurt = (p: Pas) => (p.dir === 'giratoriu' ? p.text.replace(/^La sensul giratoriu, (.)/, (_, c) => c.toUpperCase()) : p.street && p.dir !== 'intoarce' && p.text.includes(' pe ') ? scurt(p.street) : p.text);

export function despre(nav: Stare, m: Mersul) {
  const pasi = m.u.pasi, e = m.cal?.et[m.i], lin = e?.fel === 'linie' ? e : null, ultima = !m.cal || m.i === m.cal.et.length - 1; let k = m.i + m.faza, card: ComponentChildren, act: 'urcat' | 'coborat' | 'statie' | null = null, nota = '';
  if (lin && m.faza === 'astept') {
    card = <><Ico n={ICOV[lin.l.f]} s={28} /><b>{lin.l.n}</b><p class="doi"><span>Spre {lin.spre}</span><small>{lin.interval < 45 ? `trece cam la ${Math.max(2, Math.round(lin.interval))} min` : 'trece rar'}{lin.alte.length > 0 && `, merge și ${lin.alte.map(l => l.n).join(', ')}`}</small></p></>;
    act = 'urcat'; nota = `Așteaptă ${VEH[lin.l.f]} aici`;
  } else if (lin) {
    const n = lin.at.length - 1, j = Math.min(n - 1, lin.at.filter((a, i) => i > 0 && a <= nav.along + 25).length), r = n - j;
    card = <><Ico n={ICOV[lin.l.f]} s={28} /><b>{r === 1 ? 'Acum' : statii(r)}</b><p class="doi"><small>{r === 1 ? 'coboară la' : 'cobori la'}</small><span>{lin.la}</span></p></>; k += r === 1 ? 'c' : '';
    act = 'coborat'; if (r > 1) nota = `Urmează ${lin.st[j + 1]}`;
  } else {
    const p = nav.pas, urm = pasi[pasi.indexOf(p) + 1], curent = [...pasi].reverse().find(q => q.at <= nav.along + 3), sos = p.dir === 'sosire', catre = !ultima && e ? `stația ${e.spre}` : m.x.n;
    const semn = !sos && nav.panaLa > 12 ? p.semn?.t : '', trec = !sos && !semn && curent?.treci && curent.treci.at > nav.along - 10 && curent.treci.at < nav.along + 220 ? `pe lângă ${curent.treci.n}` : '';
    const text = sos ? `Până la ${catre}` : peScurt(p), sub = sos ? (curent?.street && !m.auto ? 'înainte pe ' + scurt(curent.street) : '') : semn ? semn : trec && nav.panaLa > 60 ? trec : urm && urm.dir !== 'sosire' && p.len < (m.auto ? 160 : 60) ? 'apoi ' + mic(urm.text) : ''; k += p.at.toFixed(0) + p.dir;
    card = <><Sageata dir={sos ? 'inainte' : p.dir} s={28} /><b>{metri(Math.max(5, nav.panaLa))}</b><p class={sub ? 'doi' : ''} aria-label={sos ? text : p.text}><span>{text}</span>{sub && <small>{sub}</small>}</p></>;
    if (!ultima && nav.ramas < 160 && !m.sim) act = 'statie';
  }
  return { k, card, act, nota, lin, cul: lin ? { background: culLinie(lin.l), color: lin.l.n === 'M1' ? '#12141C' : '#fff' } : undefined, ico: lin ? ICOV[lin.l.f] : ICO[m.auto ? 'auto' : 'jos'], metrou: lin?.l.f === 'm' && m.faza === 'in' && !m.sim };
}
export type Despre = ReturnType<typeof despre>;

/** cardul de direcție: rămâne pe loc, doar ce scrie în el se schimbă */
export const Directia = ({ d }: { d: Despre }) => <Apare cls="dir" role="status" style={d.cul} intra={{ k: [{ opacity: 0, transform: 'translateY(-40px) scale(.96)' }, { opacity: 1, transform: 'none' }], ms: 520, d: 260 }} iese={{ k: [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-34px)' }], ms: 200, e: 'ease-in' }}><div class="di" key={d.k}>{d.card}</div></Apare>;

export function JosMers({ d, nav, min, acc, sim, stop, urcat, coborat }: { d: Despre; nav: Stare; min: number; acc: number; sim: boolean; stop: () => void; urcat: () => void; coborat: () => void }) {
  const sare = { k: [{ opacity: 0, transform: 'translateY(14px) scale(.94)' }, { opacity: 1, transform: 'none' }], ms: 420, e: SARE };
  const chip = d.nota ? d.nota + (d.metrou ? ', după orar' : '') : !sim && !d.metrou && acc > 35 ? `GPS slab, ±${Math.round(acc)} m` : '';
  return <><div class="peste">
      {chip && <Apare cls="chip" key="chip" intra={sare} iese={coboara(8, 160)}>{chip}</Apare>}
      {d.act && <Apare cls="act" key={d.act} intra={sare} iese={coboara(8, 160)}><button onClick={d.act === 'urcat' ? urcat : coborat}>{d.act === 'urcat' ? 'Am urcat' : d.act === 'coborat' ? 'Am coborât' : 'Sunt în stație'}</button></Apare>}
      {!d.act && sim && <Apare cls="chip" key="sim" intra={{ ...urca(14, 420, 500) }} iese={coboara(8, 160)}>De probă, de {Simulare.ORI} ori mai repede</Apare>}</div>
    <Ecranul cls="ft"><div><b>{metri(nav.ramas)}</b><b>{durata(min)}</b><b>{ora(min)}</b><button onClick={stop} aria-label="Oprește navigarea"><Inchide /></button></div></Ecranul></>;
}
