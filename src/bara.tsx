// Bara de sus: pe prima pagină e căutarea, iar în celelalte ecrane se strânge și devine butonul de înapoi. Tot aici e pagina de căutare.
import { useMemo } from 'preact/hooks';
import type { ComponentChildren, RefObject } from 'preact';
import { DEMO, FEL, catOf, minute, plain, type Baza, type Loc } from './date';
import { metri } from './ghid';
import { Ico, Inapoi, Inchide, Lupa, Mini } from './icoane';
import { Insigna } from './locurile';
import { useApare } from './misca';
import { Linii, SemnStatie, cuModuri } from './mod';
import type { Recent } from './recente';
import type { FelSalvat, Salvat } from './salvate';

/** câteva locuri pe care le știe toată lumea, cât lista de căutări e scurtă */
const STIUTE = ['Ateneul Român', 'Grădina Cișmigiu', 'Palatul Parlamentului', 'Arcul de Triumf', 'Parcul Herăstrău', 'Gara de Nord'];
export const cunoscute = (baza: Baza, masoara: boolean) => STIUTE.flatMap(n => { const x = baza.repere.find(v => v.n === n); if (x && masoara) baza.masoara(x); return x ? [x] : []; });
export type ModBara = 'cauta' | 'scris' | 'inapoi' | 'fara' | 'drum';
/** ce capăt al drumului alegi */
export type Capat = 'de' | 'la';
export function Bara({ mod, w, q, setQ, inp, adaug, capat, deschide, inapoi, traseu, children }: { mod: ModBara; w: number; q: string; setQ: (q: string) => void; inp: RefObject<HTMLInputElement | null>; adaug: FelSalvat | null; capat: Capat | null; deschide: () => void; inapoi: () => void; /** deschide „De unde, până unde” */ traseu: () => void; children: ComponentChildren }) {
  const scrie = mod === 'cauta' || mod === 'scris';
  return <div class={'bara ' + mod} style={{ width: (scrie || mod === 'drum' ? w - 32 : 50) + 'px' }}>
    <button class="bb" onClick={() => (mod === 'cauta' ? inp.current?.focus() : inapoi())} aria-label={mod === 'cauta' ? 'Caută' : 'Înapoi'} tabIndex={mod === 'fara' ? -1 : 0}><i class="lu"><Lupa /></i><i class="in"><Inapoi /></i></button>
    <input ref={inp} type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" aria-label="Caută un loc sau o adresă" tabIndex={scrie ? 0 : -1} placeholder={capat ? (capat === 'de' ? 'De unde pleci?' : 'Unde ajungi?') : adaug === 'acasa' ? 'Adresa de acasă' : adaug === 'serviciu' ? 'Adresa de la serviciu' : adaug ? 'Adresa sau numele locului' : 'Unde vrei să mergi?'} value={q} onFocus={deschide} onInput={e => setQ(e.currentTarget.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') inapoi(); }} />
    <button class="sterg" onClick={() => { setQ(''); inp.current?.focus(); }} aria-label="Șterge ce ai scris" tabIndex={q && mod === 'scris' ? 0 : -1} data-on={!!q && mod === 'scris'}><Inchide /></button>
    {cuModuri && <button class="trs" onClick={traseu} tabIndex={mod === 'cauta' ? 0 : -1} aria-label="Alege de unde până unde mergi"><Ico n="path" s={21} /><b>Traseu</b></button>}
    {children}
  </div>;
}

export function Cautare({ baza, poz, gps, q, inp, adaug, capat, aici, salvate, recente, deschide, alege, alegeRecent, uita, cuGps, punct }: { baza: Baza; poz: boolean; /** pornim deja din locul arătat de GPS */ gps: boolean; q: string; inp: RefObject<HTMLInputElement | null>; adaug: FelSalvat | null; /** alegi un capăt al drumului */ capat: Capat | null; aici: () => void; salvate: Salvat[]; recente: Recent[]; deschide: (s: Salvat) => void; alege: (x: Loc) => void; alegeRecent: (r: Recent) => void; uita: () => void; cuGps: () => void; punct: () => void }) {
  const t = q.trim(), r = useMemo(() => (t.length > 1 ? baza.cauta(q) : []), [q]), ale = adaug ? [] : salvate.filter(s => t.length > 1 && plain(s.n + ' ' + s.a).includes(plain(q)));
  const stiute = useMemo(() => (adaug || recente.length > 3 ? [] : cunoscute(baza, poz)), [recente, adaug]);
  const ref = useApare<HTMLElement>(() => ({ k: [{ opacity: 0 }, { opacity: 1 }], ms: 220 }), () => ({ k: [{ opacity: 1 }, { opacity: 0 }], ms: 200 }));
  return <section ref={ref} class="cautare"><div class="scr" onTouchMove={() => { if (document.activeElement === inp.current) inp.current?.blur(); }}>
    {t.length < 2 ? <div class="pe-rand" key="gol">
      {capat && <><button class="rc" onClick={aici}><i class="bu"><Ico n="gps-fix" s={21} /></i><b>Locul în care sunt</b></button><button class="rc" onClick={punct}><i class="bu"><Ico n="map-pin" s={21} /></i><b>Aleg pe hartă</b></button>{salvate.map(s => <button class="rc" key={s.id} onClick={() => deschide(s)}><Insigna s={s} m={40} /><span class="nm"><b>{s.n}</b>{s.a && <small>{s.a}</small>}</span></button>)}</>}
      {!DEMO && !capat && (adaug ? poz : !gps) && <button class="rc" onClick={cuGps}><i class="bu"><Ico n="gps-fix" s={21} /></i><b>{adaug ? 'Locul în care sunt acum' : 'Pornesc de unde sunt'}</b></button>}
      {!capat && <button class="rc" onClick={punct}><i class="bu"><Ico n="map-pin" s={21} /></i><b>{adaug ? 'Aleg pe hartă' : 'Pornesc din alt punct de pe hartă'}</b></button>}
      {recente.length > 0 && <><div class="rt"><span>Căutate de curând</span>{!adaug && <button onClick={uita}>Șterge lista</button>}</div>{recente.map(x => <button class="rc" onClick={() => alegeRecent(x)}><i class="bu gri"><Ico n="clock-counter-clockwise" s={20} /></i><span class="nm"><b>{x.n}</b>{x.a && <small>{x.a}</small>}</span></button>)}</>}
      {stiute.length > 0 && <><div class="rt"><span>Locuri cunoscute</span></div>{stiute.map(x => <button class="rc st" key={x.id} onClick={() => alege(x)}><Mini k={x.poza!} s={52} /><span class="nm"><b>{x.n}</b></span>{poz && isFinite(x.d) && <small>{metri(x.d)}</small>}</button>)}</>}
      <p class="gol sf"><Ico n={adaug ? 'map-pin' : 'hand-tap'} s={22} /><span>{adaug || capat ? 'Scrie și numărul, de exemplu „Popa Nan 45”.' : 'Scrie și numărul, de exemplu „Popa Nan 45”. Sau ține apăsat oriunde pe hartă și te duc acolo.'}</span></p></div>
      : r.length || ale.length ? <div class="pe-rand" key="rez">{ale.map(s => <button class="li c" key={s.id} onClick={() => deschide(s)}><Insigna s={s} m={38} /><div class="nm"><b>{s.n}</b><small>{s.a || 'Loc salvat'}</small></div><div class="rr" /></button>)}
        {r.map(x => { const c = catOf(x.sub); return <button class="li c" key={x.id} onClick={() => alege(x)}>{x.poza ? <Mini k={x.poza} s={46} /> : x.mod ? <SemnStatie x={x} /> : c ? <Mini k={'c-' + c.id} s={42} /> : <i class="bu gri"><Ico n={x.fel === 'strada' && x.id[0] !== 'a' ? 'road-horizon' : 'map-pin'} s={21} /></i>}<div class="nm"><b>{x.n}</b>{x.mod && x.linii.length ? <Linii x={x} max={x.mod === 'm' ? 5 : 6} /> : <small>{x.text || x.a || (x.mod ? x.felul ?? FEL[x.mod] : x.fel === 'strada' ? 'Stradă' : FEL[x.sub] ?? '')}</small>}</div><div class="rr">{poz && isFinite(x.d) ? (minute(x.d) > 45 ? metri(x.d) : `${minute(x.d)} min`) : ''}</div></button>; })}</div>
        : <p class="gol sf" key="nimic"><Ico n="road-horizon" s={22} /><span>Nu găsesc „{t}” în București. Încearcă doar numele străzii{adaug || capat ? ' sau alege pe hartă' : ''}.</span></p>}</div></section>;
}
