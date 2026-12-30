// Ce se vede în panou pe fiecare ecran.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { DEMO, FEL, cale, catOf, minute, subOf, url, type Baza, type Loc } from './date';
import { durata, indicatii, metri } from './ghid';
import { Harta } from './harta';
import { Ico, Inchide, Mini } from './icoane';
import { Insigna } from './locurile';
import { indicatiiAuto, type DrumAuto } from './masina';
import { ora } from './mersul';
import { Apare, Ecranul, Foita, useAlune } from './misca';
import { Feluri, Linii, Pasi, SemnStatie, Variante, cuModuri, minPlan, type Fel, type Plan } from './mod';
import type { Salvat } from './salvate';
import type { Stil } from './stiluri';
import type { Ales } from './transport';

export const Min = ({ n }: { n: number }) => <span class="mi">{n < 90 ? <><b>{n}</b>min</> : <><b>{Math.floor(n / 60)}</b>h{n % 60 > 0 && <> <b>{n % 60}</b></>}</>}</span>;

export function Lista({ k, scr, sub, raza, setRaza, lista, inRaza, tab, setTab, alege, are }: { k: number; scr: number; sub: string; raza: number; setRaza: (v: number) => void; lista: Loc[]; inRaza: Loc[]; tab: string; setTab: (t: string) => void; alege: (x: Loc) => void; are: (x: Loc) => Salvat | null }) {
  const s = subOf(sub), vaz = catOf(sub)!.id === 'vaz', cat = vaz ? 60 : 6, ref = useAlune(tab), apropiat = lista[0] && Math.max(1, minute(lista[0].d));
  const rand = (x: Loc, i: number) => { const sv = are(x); return <button class={'li' + (x.poza ? ' v' : '')} key={x.id} style={{ '--i': Math.min(i, 9) }} onClick={() => alege(x)}>{x.poza ? <Mini k={x.poza} s={74} /> : <Min n={minute(x.d)} />}<div class="nm"><b>{x.n}{sv && <Insigna s={sv} m={19} />}</b>{x.mod ? x.linii.length ? <Linii x={x} max={x.mod === 'm' ? 5 : 6} /> : null : <small>{x.text || x.a || FEL[x.sub]}</small>}</div><div class="rr">{x.poza ? <Min n={minute(x.d)} /> : metri(x.d)}</div></button>; };
  return <Ecranul key={k} scr={scr}><h1>{s.n}</h1>
    {s.tabs && <div class="tb" role="tablist" ref={ref}><i class="al" aria-hidden="true" />{s.tabs.map(([k, n]) => <button role="tab" aria-selected={tab === k} class={tab === k ? 'on' : ''} onClick={e => { setTab(k); (e.currentTarget as HTMLElement).scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }}>{n}</button>)}</div>}
    <div class="scr"><div class="pe-rand" key={tab}>{inRaza.slice(0, 80).map(rand)}
      {!inRaza.length && <div class="goala"><img src={cale('sprite/pion-mare.webp')} alt="" /><p>{raza === 1 ? 'La un minut nu e nimic.' : `La ${raza} minute nu e nimic.`}{apropiat ? ` Primul e la ${durata(apropiat)}.` : ' Nu știu niciunul în București.'}</p>{apropiat && apropiat <= 20 && <button onClick={() => setRaza(apropiat)}>Întinde rigla până acolo</button>}</div>}
      {inRaza.length < cat && lista.length > inRaza.length && <><div class="dep">{inRaza.length ? 'Puțin mai departe' : 'Cele mai apropiate'}</div>{lista.slice(inRaza.length, inRaza.length + cat).map(rand)}</>}
      {inRaza.length > 80 && <p class="gol">Primele 80 din {inRaza.length}. Strânge rigla ca să alegi mai ușor.</p>}</div></div></Ecranul>;
}

export const felulLocului = (x: Loc) => x.text ?? ([x.fel === 'strada' ? 'Stradă' : x.mod ? (x.mod === 'm' ? 'Stație de metrou' : x.mod === 'g' ? 'Gară' : `Stație de ${(x.felul ?? FEL[x.mod]).toLowerCase()}`) : FEL[x.sub], x.a].filter(Boolean).join(', ') || 'Loc');
export function Locul({ k, scr, x, sv, plan, fel, i, ales, gata, gps, baza, alegeFel, setI, setAles, simuleaza, cuGps, altDe, alege }: { k: number; scr: number; x: Loc; sv: Salvat | null; plan: Plan; fel: Fel; i: number; ales: Ales; gata: '' | 'da' | 'nu'; gps: boolean; baza: Baza; alegeFel: (f: Fel) => void; setI: (i: number) => void; setAles: (a: Ales) => void; simuleaza: () => void; cuGps: () => void; altDe: () => void; alege: (x: Loc) => void }) {
  const cal = plan.tr[i] ?? null, ruta = fel === 'jos' ? plan.jos : fel === 'auto' ? plan.auto : null, min = minPlan(plan, fel, i), rest = fel === 'auto' && plan.auto ? plan.auto.rest : 0;
  const pasi = useMemo(() => (!ruta ? [] : baza.semne.pune(ruta, fel === 'auto' ? indicatiiAuto(ruta as DrumAuto, baza.strazi, '') : indicatii(ruta, baza.strazi, ''), x.id, fel === 'auto')), [ruta]);
  const langa = fel === 'jos' && plan.jos && plan.jos.len < 90 ? 'e chiar lângă tine' : '';
  return <Ecranul key={k} cls={'pel' + (x.poza ? ' cup' : '')} scr={scr}>
    <div class="pl">{x.poza && <Mini k={x.poza} s={92} />}<h1>{sv ? <Insigna s={sv} m={32} /> : x.mod && <SemnStatie x={x} m={32} />}<span>{x.n}</span>{x.mod === 'm' && <Linii x={x} />}</h1><p>{sv && x.id[0] !== 'f' ? `${sv.n}, ${felulLocului(x).toLowerCase()}` : felulLocului(x)}</p>{x.mod && x.mod !== 'm' && x.linii.length > 0 && <div class="lin"><Linii x={x} /></div>}</div>
    {cuModuri && <Feluri {...{ plan, fel, gata }} alege={alegeFel} />}
    <div class="scr cu"><Apare cls="schimba" key={fel} iese={null}>{ruta || fel === 'tr' ? <>
      {min !== null && <p class="rez"><b>Ajungi la {ora(min)}</b><span>{fel === 'tr' ? cal && `mergi ${metri(cal.mers)} pe jos` : metri(ruta!.len)}{langa && ', ' + langa}</span></p>}
      {fel === 'tr' ? <Variante {...{ tr: plan.tr, i, setI, ales, setAles, gata }} /> : <Pasi pasi={pasi} />}
      {fel === 'auto' && <p class="mic">Minutele sunt pentru o zi obișnuită, traficul de acum nu îl știu. Semnele de pe stradă au mereu prioritate.{rest > 60 ? ` De unde oprești mai ai cam ${metri(rest)} pe jos.` : ''}</p>}
      {gps && min !== null && <button class="leg" onClick={simuleaza}><i class="bu"><Ico n="play" s={18} /></i>Arată-mi întâi cum e drumul</button>}
      {!DEMO && !gps && <button class="leg" onClick={cuGps}><i class="bu"><Ico n="gps-fix" s={20} /></i>Pornește din locul în care sunt</button>}
      {cuModuri && <button class="leg" onClick={altDe}><i class="bu"><Ico n="path" s={20} /></i>Plec din alt loc</button>}</> : <p class="gol">Nu găsesc un drum până acolo. Încearcă alt mod de a merge.</p>}</Apare>
      <Alaturi baza={baza} x={x} alege={alege} /></div></Ecranul>;
}
function Alaturi({ baza, x, alege }: { baza: Baza; x: Loc; alege: (x: Loc) => void }) {
  const a = useMemo(() => (x.fel === 'loc' ? baza.aproape(x) : []), [x]); if (!a.length) return null;
  return <div class="ac"><small>La aceeași adresă</small>{a.map(y => { const c = catOf(y.sub)!; return <button onClick={() => alege(y)}><Mini k={'c-' + c.id} s={36} /><b>{y.n}</b></button>; })}</div>;
}

export function Sosire({ k, x, sv, m, min, sim, fel, rest, vazute, inapoi }: { k: number; x: Loc; sv: Salvat | null; m: number; min: number; sim: boolean; fel: Fel; rest: number; /** clădirile cunoscute pe lângă care ai trecut */ vazute: Loc[]; inapoi: (() => void) | null }) {
  const c = catOf(x.sub), t = sim ? 'Cam așa arată drumul. Când ești gata, îl facem pe bune.' : fel === 'jos' ? (m > 400 ? 'Frumoasă plimbare!' : 'A fost chiar aproape.') : fel === 'auto' ? 'Gata cu volanul.' : 'Călătorie încheiată.';
  return <Ecranul key={k} cls="aj"><div class="ajc"><div class="ajp">{sv ? <Insigna s={sv} m={62} /> : x.poza ? <Mini k={x.poza} s={96} /> : x.mod ? <SemnStatie x={x} m={62} /> : c ? <Mini k={'c-' + c.id} s={84} /> : <i class="ins mare"><Ico n="map-pin" s={34} /></i>}</div><div><h1>Ai ajuns!</h1><p class="un">{sv?.n ?? x.n}</p></div></div>
    <p class="po">{t}{rest > 60 && ` Mai ai cam ${metri(rest)} pe jos până la intrare.`}{x.mod === 'm' && !sim && ' Intrarea în stație e la câțiva pași.'}</p>
    <div class="placi"><div><b>{metri(m)}</b><small>{fel === 'jos' ? 'de mers' : 'în total'}</small></div><div><b>{durata(min)}</b><small>{fel === 'jos' ? 'pe jos' : 'pe drum'}</small></div></div>
    {vazute.length > 0 && <div class="vz"><small>{sim ? 'Treci pe lângă' : 'Ai trecut pe lângă'}</small><div class="pe-rand">{vazute.map((v, i) => <figure key={v.id} style={{ '--i': i * 3 + 14 }}><Mini k={v.poza!} s={64} /><figcaption>{v.n}</figcaption></figure>)}</div></div>}
    {inapoi && <button class="leg" onClick={inapoi}><i class="bu"><Ico n="arrow-u-up-left" s={19} /></i>Drumul înapoi, de unde ai plecat</button>}</Ecranul>;
}

const HARTI: [Stil, string, string][] = [
  ['macheta', 'Machetă', 'Orașul ca o machetă colorată. Seara se închide la culoare odată cu telefonul.'],
  ['clasica', 'Normală', 'Harta obișnuită: bulevarde galbene, parcuri verzi, nume de străzi.'],
  ['geografie', 'Geografie', 'Ca în atlas: culorile și liniile arată înălțimea terenului, cam între 55 și 97 m.'],
  ['satelit', 'Satelit', 'Imagine din 28 iunie 2026. E clară de la distanță, dar de aproape se vede neclar.'],
  ['noapte', 'Noapte', 'Hartă închisă la culoare, tot timpul.'],
];
export function Straturi({ stil, plat, inchide, alege, vedere }: { stil: Stil; plat: boolean; inchide: () => void; alege: (s: Stil) => void; vedere: (plat: boolean) => void }) {
  const ref = useAlune(plat), rand = useRef<HTMLDivElement>(null); useEffect(() => { const b = rand.current?.querySelector<HTMLElement>('.on'); if (b && b.offsetLeft > 240) rand.current!.scrollLeft = b.offsetLeft - 130; }, []);
  return <Foita cls="str" nume="Alege harta" inchide={inchide}><div class="sh"><h1>Cum vrei harta?</h1><button onClick={inchide} aria-label="Închide"><Inchide /></button></div>
    <div class="hs" ref={rand}>{HARTI.map(([id, n]) => <button key={id} aria-pressed={stil === id} class={stil === id ? 'on' : ''} onClick={() => alege(id)}><img src={cale(`stiluri/${id}.webp`)} alt="" width="104" height="78" /><b>{n}</b></button>)}</div>
    <p key={stil} class="spune">{HARTI.find(x => x[0] === stil)![2]}</p>
    <div class="sg" role="group" aria-label="Cum privești harta" ref={ref}><i class="al" aria-hidden="true" /><button aria-pressed={plat} class={plat ? 'on' : ''} onClick={() => vedere(true)}>De sus (2D)</button><button aria-pressed={!plat} class={plat ? '' : 'on'} onClick={() => vedere(false)}>În perspectivă (3D)</button></div><Descarca /></Foita>;
}

/** toată harta în telefon, pentru când nu ai internet */
function Descarca() {
  const [st, setSt] = useState<number | 'da' | 'nu' | null>(null), stop = useRef(false), tot = () => [...[...Harta.placi].map(k => url(`harta/${k}.gz`)), ...Harta.fund.map(f => url('fundal/' + f))];
  const poate = 'caches' in window && !!navigator.serviceWorker?.controller;
  useEffect(() => { if (poate) caches.open('aproape-harta').then(c => c.keys()).then(k => { if (k.length >= tot().length) setSt('da'); }).catch(() => {}); return () => { stop.current = true; }; }, []);
  if (!poate) return null;
  const ia = async () => {
    const c = await caches.open('aproape-harta'), am = new Set((await c.keys()).map(r => r.url)), lista = tot().filter(u => !am.has(u)); let n = 0, rau = 0; setSt(0); navigator.storage?.persist?.().catch(() => {});
    const unu = async () => { while (lista.length && !stop.current && rau < 4) { const u = lista.pop()!; try { const r = await fetch(u); if (!r.ok) throw 0; await c.put(u, r); } catch { rau++; } n++; setSt(Math.min(99, Math.round((n / (n + lista.length)) * 100))); } };
    await Promise.all([1, 2, 3, 4, 5].map(unu)); if (!stop.current) setSt(rau ? 'nu' : 'da');
  };
  return <button class="desc" disabled={typeof st === 'number' || st === 'da'} onClick={ia}><i class="um" style={{ transform: `scaleX(${typeof st === 'number' ? st / 100 : 0})` }} /><i class="bu"><Ico n={st === 'da' ? 'check-circle' : 'download-simple'} s={21} /></i><span><b>{st === 'da' ? 'Tot orașul e în telefon' : typeof st === 'number' ? `Descarc orașul, ${st}%` : 'Ia tot orașul cu tine'}</b><small>{st === 'da' ? 'Harta merge și fără internet.' : st === 'nu' ? 'S-a întrerupt. Apasă din nou și continui de unde a rămas.' : `Merge și fără internet. Cam ${Harta.mb}\u00a0MB.`}</small></span></button>;
}

const ios = !DEMO && /iPhone|iPad/.test(navigator.userAgent) && !(navigator as any).standalone;
export const Subsol = () => <div class="sub">{ios && <p class="sfat"><b>Pune-o pe ecranul principal.</b> În Safari apasă Partajează, apoi „Adaugă pe ecranul principal”, și o deschizi ca pe orice aplicație.</p>}<p>Harta și locurile: © contribuitorii OpenStreetMap, Overture Maps Foundation. Unele înălțimi de clădiri sunt estimate. Mersul pe jos e calculat la 4,8 km/h.</p><p>Liniile de transport: orarul oficial TPBI (STB, Metrorex și operatorii din Ilfov), versiunea din mai 2026.</p><p>Harta din satelit: conține date Copernicus Sentinel modificate, 2026. Relieful: realizat cu Copernicus WorldDEM-30 © DLR e.V. 2010-2014 și © Airbus Defence and Space GmbH 2014-2018, oferit prin COPERNICUS de Uniunea Europeană și ESA; toate drepturile rezervate.</p></div>;

/** De unde vin datele hărții: se vede câteva secunde, apoi se strânge într-un semn mic pe care îl poți apăsa. */
export function Sursa({ stil }: { stil: Stil }) {
  const [larg, setLarg] = useState(true); useEffect(() => { if (!larg) return; const t = setTimeout(() => setLarg(false), 7000); return () => clearTimeout(t); }, [larg]); useEffect(() => setLarg(true), [stil]);
  return <button class={'osm' + (larg ? '' : ' strans') + (stil === 'satelit' || stil === 'noapte' ? ' pe' : stil === 'macheta' ? ' auto' : '')} onClick={() => setLarg(!larg)} aria-label="De unde e harta: OpenStreetMap, Overture"><b>©</b><span>OpenStreetMap, Overture{stil === 'satelit' ? ', Copernicus Sentinel 2026' : stil === 'geografie' ? ', Copernicus DEM' : ''}</span></button>;
}
