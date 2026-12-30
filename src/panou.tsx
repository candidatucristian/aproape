// Panoul de jos, același pe toate ecranele. Îl tragi de oriunde: în jos ca să mărești harta, în sus ca să vezi toată lista.
// Are mereu înălțimea ecranului și doar alunecă, așa că mișcarea o face placa grafică, nu așezarea în pagină.
import { useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { arc } from './misca';

export type Niv = 0 | 1 | 2;
export type Trepte = [number, number, number];
export function Panou({ h, inalt, trepte, niv, setNiv, cls = '', children }: { h: number; /** cât se vede din el */ inalt: number; trepte: Trepte | null; niv: Niv; setNiv: (n: Niv) => void; cls?: string; children: ComponentChildren }) {
  const ref = useRef<HTMLElement>(null), R = useRef({ h, trepte, niv, setNiv }); R.current = { h, trepte, niv, setNiv };
  useEffect(() => {
    const el = ref.current!; let cur = 0; let g: { x: number; y: number; h: number; scr: HTMLElement | null; mod: '' | 'panou' | 'altul'; ly: number; lt: number; v: number; a: number } | null = null;
    const acum = () => R.current.h - new DOMMatrixReadOnly(getComputedStyle(el).transform).m42, pune = (v: number) => { el.style.transform = `translateY(${R.current.h - v}px)`; };
    const jos = (x: number, y: number, t: Element) => { if (R.current.trepte && !t.closest('.pleaca')) g = { x, y, h: acum(), scr: t.closest<HTMLElement>('.scr'), mod: '', ly: y, lt: performance.now(), v: 0, a: 0 }; };
    const misc = (x: number, y: number, e: Event) => {
      const T = R.current.trepte; if (!g || g.mod === 'altul' || !T) return; const dx = x - g.x, dy = y - g.y, { niv } = R.current;
      if (!g.mod) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 4) return;
        const sus = !g.scr || g.scr.scrollTop <= 0;
        g.mod = Math.abs(dy) > Math.abs(dx) && (dy > 0 ? sus : niv < 2) ? 'panou' : 'altul'; if (g.mod === 'altul') return; g.h = acum(); el.style.transition = ''; el.classList.add('trag');
      }
      if (e.cancelable) e.preventDefault();
      let v = g.h - dy; if (v > T[2]) v = T[2] + (v - T[2]) * .15; if (v < T[0]) v = T[0] - (T[0] - v) * .2;
      const t = performance.now(); if (t > g.lt) g.v = .6 * ((y - g.ly) / (t - g.lt)) + .4 * g.v; g.ly = y; g.lt = t; g.a = v; pune(v);
    };
    const gata = () => {
      if (!g) return; const a = g; g = null; if (a.mod !== 'panou') return; el.classList.remove('trag');
      const { trepte: T, niv, setNiv } = R.current; if (!T) return; const v = performance.now() - a.lt > 90 ? 0 : a.v, h = a.a - v * 190;
      const treapta = (y: number) => [0, 1, 2].reduce((b, i) => (Math.abs(T[i] - y) < Math.abs(T[b] - y) ? i : b), 0) as Niv;
      let n = treapta(h); if (Math.abs(n - niv) > 1 && treapta(a.a) !== n) n = 1; // o mișcare iute mută doar o treaptă
      if (n === niv && Math.abs(a.a - a.h) > 46) n = Math.max(0, Math.min(2, niv + (a.a > a.h ? 1 : -1))) as Niv; // un gest clar mută măcar o treaptă
      const s = arc(a.a - T[n], v); el.style.transition = s ? `transform ${s.ms}ms ${s.e}` : ''; el.offsetWidth; pune(T[n]); clearTimeout(cur); cur = window.setTimeout(() => { el.style.transition = ''; }, (s?.ms ?? 0) + 60); if (n !== niv) setNiv(n);
    };
    const ts = (e: TouchEvent) => { if (e.touches.length === 1) jos(e.touches[0].clientX, e.touches[0].clientY, e.target as Element); else gata(); }, tm = (e: TouchEvent) => misc(e.touches[0].clientX, e.touches[0].clientY, e);
    const mm = (e: MouseEvent) => misc(e.clientX, e.clientY, e), mu = () => { removeEventListener('mousemove', mm); removeEventListener('mouseup', mu); gata(); };
    const md = (e: MouseEvent) => { if (!(e.target as Element).closest('.scr,.rg')) { jos(e.clientX, e.clientY, e.target as Element); addEventListener('mousemove', mm); addEventListener('mouseup', mu); } };
    el.addEventListener('touchstart', ts, { passive: true }); el.addEventListener('touchmove', tm, { passive: false }); el.addEventListener('touchend', gata); el.addEventListener('touchcancel', gata); el.addEventListener('mousedown', md);
    return () => mu();
  }, []);
  return <section ref={ref} class={`pa ${cls} n${trepte ? niv : 1}`} style={{ height: h + 'px', '--asc': h - inalt + 'px', transform: `translateY(${h - inalt}px)` }}>
    {trepte && <button class="maner" aria-label={niv ? 'Micșorează panoul, ca să vezi harta' : 'Deschide panoul'} onClick={() => setNiv(niv ? (niv - 1) as Niv : 1)}><i /></button>}{children}</section>;
}
