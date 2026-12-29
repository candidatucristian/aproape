import { render } from 'preact';
import { App } from './app';
import { Baza, DEMO, url } from './date';
import { Harta } from './harta';
import { Logo } from './icoane';
import { Simulare } from './loc';
import { mem } from './mem';
import { TEME, type Stil } from './stiluri';
import './stil.css';

const $ = (id: string) => document.getElementById(id)!;
function Splash({ err }: { err?: string }) { return <><Logo s={150} /><b>Aproape</b><p>{err ?? 'Bucureștiul, măsurat în minute de mers.'}</p>{err && <button onClick={() => location.reload()}>Încearcă din nou</button>}</>; }

const $h = document.documentElement, mq = matchMedia('(prefers-color-scheme: dark)');
const noapte = () => ($h.dataset.theme ? $h.dataset.theme === 'dark' : mq.matches);

async function start() {
  $h.classList.toggle('noapte', noapte());
  render(<Splash />, $('splash'));
  try {
    const [baza, placi] = await Promise.all([Baza.load(() => {}), fetch(url('data/placi.json')).then(r => r.json() as Promise<{ mb: number; k: string[]; f: string[] }>)]);
    Harta.placi = new Set(placi.k); Harta.mb = placi.mb; Harta.fund = placi.f; const stil = mem.get('stil') ?? 'macheta';
    const harta = new Harta($('harta'), baza, noapte(), stil in TEME && stil !== 'machetaN' ? stil as Stil : 'macheta', mem.get('plat') === '1');
    const schimba = () => { const n = noapte(); $h.classList.toggle('noapte', n); harta.tema(n); };
    mq.addEventListener('change', schimba); new MutationObserver(schimba).observe($h, { attributeFilter: ['data-theme'] });
    render(<App baza={baza} harta={harta} />, $('ui'));
    if (import.meta.env.DEV || location.hash === '#test') Object.assign(window, { harta, baza, Simulare });
    await Promise.race([harta.gata, new Promise(r => setTimeout(r, 6000))]);
    $('splash').classList.add('gata'); setTimeout(() => $('splash').remove(), 400);
  } catch (e) {
    console.error(e);
    const webgl = !document.createElement('canvas').getContext('webgl2');
    render(<Splash err={webgl ? 'Telefonul acesta nu poate desena harta 3D. Încearcă să actualizezi iOS-ul.' : 'Nu am putut încărca harta. Verifică internetul.'} />, $('splash'));
  }
}
start();
if ('serviceWorker' in navigator && import.meta.env.PROD && !DEMO) addEventListener('load', () => navigator.serviceWorker.register(new URL('sw.js', new URL(import.meta.env.BASE_URL, location.href)).href).catch(() => {}));

// o versiune nouă cât timp aplicația era deschisă: se reîncarcă când revii la ea, dar niciodată în timpul navigării
if ('serviceWorker' in navigator && !DEMO) {
  let vechi = !!navigator.serviceWorker.controller, noua = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { noua = vechi; vechi = true; });
  document.addEventListener('visibilitychange', () => { if (noua && document.visibilityState === 'visible' && !document.querySelector('.dir, .nume')) location.reload(); });
}
