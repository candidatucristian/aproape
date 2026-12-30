// „De unde, până unde”: cele două capete, cu ce mergi, cea mai apropiată stație și linia pe care o iei.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { DEMO, type Baza, type Loc } from './date';
import { durata, indicatii, metri } from './ghid';
import { cunoscute } from './bara';
import { Caret, Ico, Mini } from './icoane';
import { Insigna } from './locurile';
import { indicatiiAuto, type DrumAuto } from './masina';
import { ora } from './mersul';
import { Apare, Ecranul, useAlune } from './misca';
import { Fir, ICO, ICOV, Nr, Pasi, SemnStatie, VEH, minPlan, schimbari, statii, type Plan } from './mod';
import { CU, alesDin, felDin, type Cu, type Traseul } from './planul';
import type { Recent } from './recente';
import type { Salvat } from './salvate';
import { numeSt, type FelStatie, type LiniaDe, type Linie, type StatieDe } from './transport';

const NUMEC: Record<Cu, string> = { '': 'Orice', b: 'Autobuz', t: 'Tramvai', m: 'Metrou', jos: 'Pe jos', auto: 'Mașină' };
const ICOC = (c: Cu) => (c === '' ? 'shuffle' : c === 'jos' || c === 'auto' ? ICO[c] : ICOV[c]);
const FEL3: FelStatie[] = ['b', 't', 'm'];
const semn = (f: FelStatie) => ({ mod: f }) as Loc;

/** Cele două câmpuri din bara de sus. */
export function Capete({ de, la, on, cauta, inverseaza }: { de: string; la: string; on: boolean; cauta: (c: 'de' | 'la') => void; inverseaza: () => void }) {
  const [rot, setRot] = useState(0), t = on ? 0 : -1;
  return <div class="cap2" inert={!on}><i class="cp0" aria-hidden="true" />
    <button class="cp" tabIndex={t} onClick={() => cauta('de')}><small>De la</small><b key={de}>{de}</b></button>
    <button class={'cp' + (la ? '' : ' gol2')} tabIndex={t} onClick={() => cauta('la')}><small>Până la</small><b key={la}>{la || 'Alege locul'}</b></button>
    <button class="inv" tabIndex={t} disabled={!la} onClick={() => { setRot(rot + 180); inverseaza(); }} aria-label="Schimbă între ele plecarea și sosirea"><i style={{ transform: `rotate(${rot}deg)` }}><Ico n="arrows-down-up" s={22} /></i></button></div>;
}

/** Cu ce mergi, cu minutele fiecăruia. Minutele se calculează pe rând, ca apăsarea să rămână iute. */
function Moduri({ T, cu, alege, gata }: { T: Traseul | null; cu: Cu; alege: (c: Cu) => void; gata: string }) {
  const ref = useAlune(cu), [min, setMin] = useState<{ la: Loc | null; de: string; m: Partial<Record<Cu, number | null>> }>({ la: null, de: '', m: {} });
  useEffect(() => {
    if (!T) return; let viu = true; const de = T.de.join(), alt = min.la !== T.la; if (alt) setMin({ la: T.la, de, m: {} });
    (async () => { await new Promise(r => setTimeout(r, alt ? 380 : 60)); for (const c of CU) { if (!viu) return; if (c !== 'jos' && gata !== 'da') continue; const m = T.min(c); setMin(o => ({ la: T.la, de, m: { ...o.m, [c]: m } })); await new Promise(r => setTimeout(r, 24)); } })();
    return () => { viu = false; };
  }, [T, gata]);
  useEffect(() => { const b = ref.current?.querySelector<HTMLElement>('.on'), r = ref.current; if (b && r) r.scrollTo({ left: b.offsetLeft - (r.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); }, [cu]);
  return <div class="cuce" role="group" aria-label="Cu ce mergi" ref={ref}><i class="al" aria-hidden="true" />{CU.map(c => { const m = T && min.la === T.la ? min.m[c] : undefined; return <button key={c} aria-pressed={cu === c} class={cu === c ? 'on' : ''} onClick={() => alege(c)}><Ico n={ICOC(c)} s={23} /><small>{NUMEC[c]}</small>{T && <b>{m === undefined ? (gata === 'nu' && c !== 'jos' ? '–' : '…') : m === null ? '–' : durata(m).replace(/(h \d+) min$/, '$1')}</b>}</button>; })}</div>;
}

const trece = (x: LiniaDe) => (x.interval === Infinity ? 'nu circulă la ora asta' : x.interval < 2 ? 'trece foarte des' : x.interval > 45 ? 'trece rar, cam o dată pe oră' : `trece cam la ${Math.round(x.interval)} min`);
/** O stație și tot ce pleacă din ea; liniile care te duc direct sunt primele. */
function LaStatie({ s, titlu, fara }: { s: StatieDe; titlu: string; fara: Linie[] }) {
  const [tot, setTot] = useState(false), a = s.linii.filter(x => !fara.includes(x.l)); if (!a.length) return null;
  return <section class="las"><div class="rt"><span>{titlu}</span></div>
    <div class="ls0"><SemnStatie x={semn(s.f)} m={40} /><div><b>{s.n}</b><small>{metri(s.m)}, {durata(s.m / 80)} pe jos</small></div></div>
    <ul>{a.slice(0, tot ? 99 : a.length > 5 ? 4 : 5).map(x => <li key={x.l.n}><Nr l={x.l} mare /><div><b>{x.spre.length ? 'spre ' + x.spre.slice(0, 2).join(' sau ') : 'capăt de linie'}</b><small>{x.pana && x.interval === Infinity ? `nu circulă la ora asta; ziua te duce până la ${x.pana.la}` : x.pana ? <em>te duce direct până la {x.pana.la}, {statii(x.pana.st)}</em> : trece(x)}</small></div></li>)}</ul>
    {!tot && a.length > 5 && <button class="mai" onClick={() => setTot(true)}>Încă {a.length - 4} linii<Caret /></button>}</section>;
}

/** Cele mai apropiate stații, câte una de fiecare fel, cu numerele care trec pe acolo. */
function Aproape({ T, alege }: { T: Traseul; alege: (c: Cu) => void }) {
  const a = useMemo(() => FEL3.flatMap(f => { const s = T.statie(f); return s && s.m < 3200 ? [s] : []; }).sort((x, y) => x.m - y.m), [T]); if (!a.length) return null;
  return <section class="las"><div class="rt"><span>Cele mai apropiate stații</span></div>{a.map(s => { const d = s.linii.filter(x => x.pana), max = 6; return <button class="ast" key={s.f} onClick={() => alege(s.f)}><SemnStatie x={semn(s.f)} m={40} />
    <span class="nm"><b>{s.n}</b><span class="lns">{s.linii.slice(0, max).map(x => (x.pana || s.f === 'm' ? <Nr l={x.l} /> : <i class="ln n">{x.l.n}</i>))}{s.linii.length > max && <em>+{s.linii.length - max}</em>}</span>{d.length > 0 && <small>{d.length === 1 ? `${d[0].l.n} te duce` : `${d.slice(0, 2).map(x => x.l.n).join(' și ')} te duc`} până la {d[0].pana!.la}</small>}</span>
    <span class="mi"><b>{Math.max(1, Math.round(s.m / 80))}</b>min</span></button>; })}</section>;
}

export function Drumul({ k, scr, la, cu, i, T, plan, baza, gata, aici, gps, salvate, recente, alege, setCu, setI, cauta, deschide, alegeRecent, simuleaza }: { k: number; scr: number; la: Loc | null; cu: Cu; i: number; T: Traseul | null; plan: Plan | null; baza: Baza; gata: '' | 'da' | 'nu'; /** pleci chiar de unde ești */ aici: boolean; gps: boolean; salvate: Salvat[]; recente: Recent[]; alege: (x: Loc) => void; setCu: (c: Cu) => void; setI: (i: number) => void; cauta: () => void; deschide: (s: Salvat) => void; alegeRecent: (r: Recent) => void; simuleaza: () => void }) {
  const fel = felDin(cu), ales = alesDin(cu), r = useRef<HTMLDivElement>(null), ruta = !plan ? null : fel === 'jos' ? plan.jos : fel === 'auto' ? plan.auto : null, min = plan ? minPlan(plan, fel, i) : null, cal = plan?.tr[i] ?? null;
  const pasi = useMemo(() => (!ruta || !la ? [] : baza.semne.pune(ruta, fel === 'auto' ? indicatiiAuto(ruta as DrumAuto, baza.strazi, '') : indicatii(ruta, baza.strazi, ''), la.id, fel === 'auto')), [ruta]);
  const prima = useRef(true); useEffect(() => { if (prima.current) { prima.current = false; return; } const s = r.current?.closest('.ecran')?.querySelector('.scr'); if (s) s.scrollTop = 0; }, [cu, i, la]);
  const st = T && gata === 'da' && fel === 'tr' && ales ? T.statie(ales) : null, urci = cal?.linii[0], aceeasi = !!st && !!urci && st.n === numeSt(urci.de);
  const h = new Date().getHours(), sine = gps && aici;
  return <Ecranul key={k} cls="pln" scr={scr}><div ref={r}><Moduri {...{ T, cu, gata }} alege={setCu} /></div>
    <div class="scr cu">{!la ? <div class="pe-rand"><h1>Unde ajungi?</h1>
      <button class="rc" onClick={cauta}><i class="bu"><Ico n="magnifying-glass" s={21} /></i><b>Caut un loc sau o adresă</b></button>
      {salvate.map(s => <button class="rc" key={s.id} onClick={() => deschide(s)}><Insigna s={s} m={40} /><span class="nm"><b>{s.n}</b>{s.a && <small>{s.a}</small>}</span></button>)}
      {recente.slice(0, 4).map(x => <button class="rc" onClick={() => alegeRecent(x)}><i class="bu gri"><Ico n="clock-counter-clockwise" s={20} /></i><span class="nm"><b>{x.n}</b>{x.a && <small>{x.a}</small>}</span></button>)}
      {recente.length < 3 && <><div class="rt"><span>Locuri cunoscute</span></div>{cunoscute(baza, true).map(x => <button class="rc st" key={x.id} onClick={() => alege(x)}><Mini k={x.poza!} s={52} /><span class="nm"><b>{x.n}</b></span></button>)}</>}</div>
      : T?.aici ? <p class="gol">Pleci și ajungi în același loc. Schimbă unul dintre ele, sus.</p>
      : !T || !plan ? null : <Apare cls="schimba" key={cu} iese={null}>
        {min !== null && <p class="rez"><b>Ajungi la {ora(min)}</b><span>{durata(min)}, {fel === 'tr' ? `${metri(cal!.mers)} pe jos` : metri(ruta!.len)}</span></p>}
        {fel === 'tr' && (gata !== 'da' ? <p class="gol">{gata === 'nu' ? 'Nu am putut încărca liniile. Verifică internetul și deschide din nou.' : 'Încarc liniile…'}</p>
          : cal ? <Apare cls="schimba" key={i} iese={null}><Fir c={cal} la={la.n} titlu={aceeasi ? 'Cea mai apropiată stație' : ''} /></Apare>
          : <div class="lip"><p>{h < 5 || h >= 23 ? `La ora asta ${ales ? VEH[ales] : 'transportul'} nu te mai duce până acolo.` : T.jos && T.jos.len < 1300 ? `E aproape: pe jos faci ${durata(T.jos.len / 80)}, ${ales ? VEH[ales] : 'transportul'} nu te scutește de mers.` : ales ? `Doar cu ${VEH[ales]} nu ajungi până acolo.` : 'Nicio linie nu te ajută până acolo.'}</p>{(() => { const alt: Cu = ales && T.min('') !== null ? '' : T.min('jos') !== null && T.min('jos')! <= 45 ? 'jos' : 'auto', m = T.min(alt); return m !== null && <button onClick={() => setCu(alt)}>{alt === '' ? 'Vezi cu ce ajungi' : NUMEC[alt]}, {durata(m)}</button>; })()}</div>)}
        {fel === 'tr' && plan.tr.length > 1 && <section class="las"><div class="rt"><span>Poți merge și așa</span></div><div class="vas">{plan.tr.map((v, q) => q !== i && <button class="va" key={q} onClick={() => setI(q)}><b>{durata(v.min)}</b><span class="lns">{v.linii.map((e, w) => <>{w > 0 && <em>›</em>}<Nr l={e.l} /></>)}</span><small>{schimbari(v.linii.length)}, {metri(v.mers)} pe jos</small></button>)}</div></section>}
        {st && <LaStatie key={ales} s={st} titlu={aceeasi ? `Din ${st.n} mai pleacă` : `Cea mai apropiată stație de ${ales === 'm' ? 'metrou' : ales === 't' ? 'tramvai' : 'autobuz'}`} fara={aceeasi ? [urci!.l, ...urci!.alte] : []} />}
        {(fel === 'jos' || cu === '') && gata === 'da' && <Aproape T={T} alege={setCu} />}
        {ruta && <>{fel === 'jos' && <div class="rt"><span>Drumul pas cu pas</span></div>}<Pasi pasi={pasi} /></>}
        {fel !== 'tr' && !ruta && <p class="gol">{fel === 'auto' && gata !== 'da' ? (gata ? 'Nu am putut încărca drumurile pentru mașină. Verifică internetul.' : 'Încarc drumurile…') : 'Nu găsesc un drum până acolo. Încearcă alt mod de a merge.'}</p>}
        {fel === 'auto' && ruta && <p class="mic">Minutele sunt pentru o zi obișnuită, traficul de acum nu îl știu. Semnele de pe stradă au mereu prioritate.</p>}
        {fel === 'tr' && gata === 'da' && <p class="mic">După orarul oficial. Nu văd unde e vehiculul chiar acum, așa că minutele sunt o medie.</p>}
        {!DEMO && sine && min !== null && <button class="leg" onClick={simuleaza}><i class="bu"><Ico n="play" s={18} /></i>Arată-mi întâi cum e drumul</button>}</Apare>}</div></Ecranul>;
}
