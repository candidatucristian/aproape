// Cu ce mergi: pe jos, cu mașina sau cu transportul în comun.
import { useState } from 'preact/hooks';
import { DEMO, type Loc, type Mod } from './date';
import { Apare, useAlune } from './misca';
import { durata, metri, type Pas } from './ghid';
import type { Path } from './graf';
import { LINII, type Bucata } from './harta';
import { Caret, Ico, Sageata } from './icoane';
import type { DrumAuto } from './masina';
import type { Ales, Calatorie, EtLinie, Linie } from './transport';

export type Fel = 'jos' | 'tr' | 'auto';
export interface Plan { jos: Path | null; auto: DrumAuto | null; tr: Calatorie[] }
export const ICO: Record<Fel, string> = { jos: 'person-simple-walk', tr: 'tram', auto: 'car' };
const NUME: Record<Fel, string> = { jos: 'Pe jos', tr: 'Transport', auto: 'Mașină' };
export const VEH: Record<Linie['f'], string> = { m: 'metroul', t: 'tramvaiul', o: 'troleibuzul', b: 'autobuzul' };
export const ICOV: Record<Linie['f'], string> = { m: 'train-simple', t: 'tram', o: 'bus', b: 'bus' };
/** culoarea și semnul fiecărui fel de stație */
export const CULV: Record<Mod, string> = { m: '#1433E6', t: '#D4330F', b: '#0B8A55', o: '#6A3FC4', g: '#4A5163' };
export const SemnStatie = ({ x, m = 38 }: { x: Loc; m?: number }) => <i class="ss" style={{ width: m + 'px', height: m + 'px', background: CULV[x.mod!] }}><Ico n={x.mod === 'g' ? 'train-simple' : ICOV[x.mod!]} s={Math.round(m * .58)} /></i>;
export const Linii = ({ x, max = 99 }: { x: Loc; max?: number }) => <span class="lns">{x.linii.slice(0, max).map(l => <i class={'ln' + (LINII[l] ? '' : ' n')} style={LINII[l] ? { background: LINII[l], color: l === 'M1' ? '#12141C' : '#fff' } : undefined}>{l}</i>)}{x.linii.length > max && <em>+{x.linii.length - max}</em>}</span>;
export const minAuto = (d: DrumAuto) => d.sec[d.sec.length - 1] / 60;
export const minPlan = (p: Plan, f: Fel, i = 0): number | null => (f === 'jos' ? (p.jos ? p.jos.len / 80 : null) : f === 'auto' ? (p.auto ? minAuto(p.auto) : null) : p.tr[i]?.min ?? null);
export const culLinie = (l: Linie) => LINII[l.n] ?? l.c;
export const Nr = ({ l, mare }: { l: Linie; mare?: boolean }) => <i class={'ln' + (mare ? ' mr' : '')} style={{ background: culLinie(l), color: l.n === 'M1' ? '#12141C' : '#fff' }}>{l.n}</i>;
export const statii = (n: number) => (n === 1 ? 'o stație' : `${n} ${n % 100 >= 20 || (n % 100 === 0 && n) ? 'de ' : ''}stații`);

export function Feluri({ plan, fel, alege, gata }: { plan: Plan; fel: Fel; alege: (f: Fel) => void; gata: string }) {
  const ref = useAlune(fel);
  return <div class="fel" role="group" aria-label="Cum mergi" ref={ref}><i class="al" aria-hidden="true" />{(['jos', 'tr', 'auto'] as Fel[]).map(f => { const m = minPlan(plan, f), lipsa = m === null && (f === 'jos' || gata !== ''); return <button aria-pressed={fel === f} class={fel === f ? 'on' : ''} disabled={lipsa && f !== 'tr'} onClick={() => alege(f)}><Ico n={ICO[f]} s={23} /><span><b>{m === null ? (lipsa ? '–' : '…') : durata(m).replace(/(h \d+) min$/, '$1')}</b><small>{NUME[f]}</small></span></button>; })}</div>;
}
export const bucatiDin = (c: Calatorie, de = 0): Bucata[] => c.et.slice(de).map(e => (e.fel === 'mers' ? { pts: e.path.pts, k: 'pas' as const } : { pts: e.path.pts, k: 'drum' as const, c: culLinie(e.l) }));

/** Drumul cu transportul, desenat ca harta unei linii: unde urci, ce număr iei, câte stații, unde cobori. */
export function Fir({ c, la, titlu }: { c: Calatorie; la?: string; /** ce scrie deasupra primei stații */ titlu?: string }) {
  const [desc, setDesc] = useState(-1), prima = c.et.findIndex(e => e.fel === 'linie');
  return <ol class="fir">{c.et.map((e, k) => e.fel === 'mers'
    ? <li class="pas"><Ico n="person-simple-walk" s={19} /><p><b>Mergi {metri(e.path.len)}</b>, {durata(e.min)}{k === c.et.length - 1 && la ? `, până la ${la}` : k === c.et.length - 1 ? ', până la destinație' : ''}</p></li>
    : <li class="tr" style={{ '--c': culLinie(e.l), '--pe': e.l.n === 'M1' ? '#12141C' : '#fff' }}>
      <div class="cs"><small>{k === prima && titlu ? titlu : 'Urci la'}</small><b>{e.de}</b></div>
      <div class="lin3"><i class="nrm"><Ico n={ICOV[e.l.f]} s={21} />{e.l.n}</i><p><b>spre {e.spre}</b><small>{interval(e)}</small></p></div>
      {e.alte.length > 0 && <p class="alte">Merge și {e.alte.map((l, q) => <>{q > 0 && ' '}<Nr l={l} /></>)}</p>}
      {e.st.length > 2 ? <button class="opr" aria-expanded={desc === k} onClick={() => setDesc(desc === k ? -1 : k)}>{statii(e.st.length - 1)}, {durata(e.min)}<Caret /></button> : <p class="opr">{statii(1)}, {durata(e.min)}</p>}
      {desc === k && <ul class="pe-rand">{e.st.slice(1, -1).map((n, q) => <li style={{ '--i': Math.min(q, 9) }}>{n}</li>)}</ul>}
      <div class="cs"><small>Cobori la</small><b>{e.la}</b></div></li>)}</ol>;
}

const ALES: [Ales, string][] = [['', 'Orice'], ['m', 'Metrou'], ['t', 'Tramvai'], ['b', 'Autobuz']];
export const schimbari = (n: number) => (n <= 1 ? 'fără schimbare' : n === 2 ? 'o schimbare' : `${n - 1} schimbări`);
const interval = (e: EtLinie) => (e.interval < 2 ? 'trece foarte des' : e.interval > 45 ? 'trece rar, cam o dată pe oră' : `trece cam la ${Math.round(e.interval)} min`);
export function Variante({ tr, i, setI, ales, setAles, gata }: { tr: Calatorie[]; i: number; setI: (i: number) => void; ales: Ales; setAles: (a: Ales) => void; gata: string }) {
  const c = tr[i], ora = new Date().getHours();
  const ref = useAlune(ales);
  return <><div class="fil" role="group" ref={ref} aria-label="Cu ce vrei să mergi"><i class="al" aria-hidden="true" />{ALES.map(([a, n]) => <button aria-pressed={ales === a} class={ales === a ? 'on' : ''} onClick={() => setAles(a)}>{n}</button>)}</div>
    {!tr.length && <p class="gol">{gata !== 'da' ? (gata === 'nu' ? 'Nu am putut încărca liniile. Verifică internetul și deschide din nou locul.' : 'Încarc liniile…') : ora < 5 || ora >= 23 ? 'La ora asta nu mai trece nimic potrivit. Primele curse pleacă pe la 5 dimineața.' : ales ? 'Doar așa nu ajungi ușor. Încearcă „Orice”.' : 'Nu e nicio linie care să te ajute până acolo. Pe jos sau cu mașina e mai simplu.'}</p>}
    {tr.length > 1 && <div class="vas">{tr.map((v, k) => <button class={'va' + (k === i ? ' on' : '')} aria-pressed={k === i} onClick={() => setI(k)}><b>{durata(v.min)}</b><span class="lns">{v.linii.map((e, q) => <>{q > 0 && <em>›</em>}<Nr l={e.l} /></>)}</span><small>{schimbari(v.linii.length)}, {metri(v.mers)} pe jos</small></button>)}</div>}
    {c && <Apare cls="schimba" iese={null} key={i + ales}><Fir c={c} /></Apare>}
    {c && <p class="mic">După orarul oficial. Nu văd unde e vehiculul chiar acum, așa că minutele sunt o medie.</p>}</>;
}
export const Pasi = ({ pasi }: { pasi: Pas[] }) => <ol class="sts">{pasi.slice(0, -1).map(p => { const jos = [p.semn?.t, p.treci && `treci pe lângă ${p.treci.n}`].filter(Boolean).join(', '); return <li><Sageata dir={p.dir} s={20} /><span>{p.text}{jos && <small>{jos}</small>}</span><b>{metri(Math.max(5, p.len))}</b></li>; })}</ol>;
export const cuModuri = !DEMO;
