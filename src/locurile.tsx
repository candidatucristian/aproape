// Ecranele pentru locurile salvate: banda de pe prima pagină și foaia în care le dai un nume.
import { useEffect, useRef, useState } from 'preact/hooks';
import { DEMO } from './date';
import { durata } from './ghid';
import { Ico, Inchide } from './icoane';
import { Foita, useAlune } from './misca';
import { ICO, type Fel } from './mod';
import { NUME, culoare, initiala, type FelSalvat, type Salvat } from './salvate';

export const Insigna = ({ s, m = 34 }: { s: Pick<Salvat, 'fel' | 'c' | 'n'>; m?: number }) => <i class={'ins ' + s.fel} style={{ width: m + 'px', height: m + 'px', background: culoare(s), fontSize: m * .5 + 'px' }}>{s.fel === 'alt' ? initiala(s.n) : <Ico n={s.fel === 'acasa' ? 'house' : 'briefcase'} s={m * .58} />}</i>;
export type MinSv = Record<string, { f: Fel; min: number } | null>;
export function Banda({ a, min, deschide, pleaca, adauga }: { a: Salvat[]; min: MinSv; deschide: (s: Salvat) => void; pleaca: (s: Salvat) => void; adauga: (f: FelSalvat) => void }) {
  const lipsa = (['acasa', 'serviciu'] as FelSalvat[]).filter(f => !a.some(s => s.fel === f));
  return <div class="sv" role="group" aria-label="Locurile mele">
    {a.map(s => { const m = min[s.id]; return <div class="sc" key={s.id}><button class="sb" onClick={() => deschide(s)}><Insigna s={s} /><b>{s.n}</b><small>{m ? <><Ico n={ICO[m.f]} s={15} />{durata(m.min)}</> : m === null ? 'prea departe' : <i class="abia" />}</small></button><button class="sp" onClick={() => pleaca(s)} aria-label={`Pornește spre ${s.n}`}><Ico n="navigation-arrow" s={19} /></button></div>; })}
    {lipsa.map(f => <button class="sc gl" key={f} onClick={() => adauga(f)}><Insigna s={{ fel: f, c: 0, n: '' }} /><b>{NUME[f]}</b><small>Adaugă adresa</small></button>)}
    <button class="sc gl" onClick={() => adauga('alt')}><i class="ins plus"><svg width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M9 2v14M2 9h14" /></svg></i><b>Alt loc</b><small>Un prieten, sala</small></button></div>;
}

export interface Foaie { id?: string; fel: FelSalvat; n: string; a: string; /** cum se numea locul în listă */ o?: string }
const safari = !DEMO && /iPhone|iPad/.test(navigator.userAgent) && !(navigator as any).standalone;
/** numele și felul locului; la unul deja salvat, tot aici îl muți sau îl ștergi */
export function Nume({ f, are, gata, inchide, muta, sterge }: { f: Foaie; are: (x: FelSalvat) => boolean; gata: (fel: FelSalvat, n: string) => void; inchide: () => void; muta: () => void; sterge: () => void }) {
  const [fel, setFel] = useState(f.fel), [n, setN] = useState(f.fel === 'alt' ? f.n : ''), [sigur, setSigur] = useState(false), i = useRef<HTMLInputElement>(null), al = useAlune(fel);
  useEffect(() => { if (!f.id && f.fel === 'alt') i.current?.focus(); }, []);
  const bun = fel !== 'alt' || n.trim().length > 0;
  return <Foita cls="nume" nume="Salvează locul" inchide={inchide}><form onSubmit={e => { e.preventDefault(); if (bun) gata(fel, n); }}>
    <div class="sh"><h1>{f.id ? 'Schimbi ceva?' : 'Îl ții minte?'}</h1><button type="button" onClick={inchide} aria-label="Închide"><Inchide /></button></div>
    <div class="sg" role="group" aria-label="Ce fel de loc e" ref={al}><i class="al" aria-hidden="true" />{(['acasa', 'serviciu', 'alt'] as FelSalvat[]).map(x => <button type="button" aria-pressed={fel === x} class={fel === x ? 'on' : ''} onClick={() => setFel(x)}>{x === 'alt' ? 'Alt loc' : NUME[x]}</button>)}</div>
    {fel === 'alt' ? <input ref={i} class="nm" value={n} maxLength={24} placeholder="Cum îi spui? De exemplu: Andrei" autocomplete="off" enterkeyhint="done" onInput={e => setN(e.currentTarget.value)} /> : <p>{are(fel) && f.fel !== fel ? `Ai deja o adresă la „${NUME[fel]}”. O înlocuiesc cu asta.` : fel === 'acasa' ? 'Îl pun primul pe pagina de start, ca să ajungi acasă dintr-o apăsare.' : 'Îl pun pe pagina de start, ca să pornești dintr-o apăsare.'}</p>}
    {f.a && <p class="ad"><Ico n="map-pin" s={17} />{f.a}</p>}
    <div class="st2"><button class="go" disabled={!bun}>Salvează</button></div>
    {f.id && <div class="du"><button type="button" onClick={muta}><Ico n="map-pin" s={20} />Mută pe hartă</button><button type="button" class="ro2" onClick={() => (sigur ? sterge() : setSigur(true))}><Ico n="trash" s={20} />{sigur ? 'Sigur? Apasă iar' : 'Șterge'}</button></div>}
    <small class="nota">{safari && !f.id ? 'Sfat: pune întâi aplicația pe ecranul principal (Partajează, apoi „Adaugă pe ecranul principal”) și salvează de acolo. În Safari, adresele se pot șterge dacă nu deschizi pagina o săptămână.' : 'Adresele rămân doar la tine în telefon.'}</small></form></Foita>;
}
