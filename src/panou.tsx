// Panoul de jos. Îl tragi de oriunde: în jos ca să mărești harta, în sus ca să vezi toată lista.
import { useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';

export type Niv = 0 | 1 | 2;
export function Panou({ trepte, niv, setNiv, cls = '', children }: { trepte: [number, number, number]; niv: Niv; setNiv: (n: Niv) => void; cls?: string; children: ComponentChildren }) {
  const ref = useRef<HTMLElement>(null), R = useRef({ trepte, niv, setNiv }); R.current = { trepte, niv, setNiv };
  useEffect(() => {
    const el = ref.current!; let g: { x: number; y: number; h: number; scr: HTMLElement | null; mod: '' | 'panou' | 'altul'; ly: number; lt: number; v: number } | null = null;
    const jos = (x: number, y: number, t: Element) => { g = { x, y, h: el.offsetHeight, scr: t.closest<HTMLElement>('.scr'), mod: '', ly: y, lt: performance.now(), v: 0 }; };
    const misc = (x: number, y: number, e: Event) => {
      if (!g || g.mod === 'altul') return; const dx = x - g.x, dy = y - g.y, { trepte: T, niv } = R.current;
      if (!g.mod) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 4) return;
        const sus = !g.scr || g.scr.scrollTop <= 0;
        g.mod = Math.abs(dy) > Math.abs(dx) && (dy > 0 ? sus : niv < 2) ? 'panou' : 'altul'; if (g.mod === 'altul') return; el.classList.add('trag');
      }
      if (e.cancelable) e.preventDefault();
      let h = g.h - dy; if (h > T[2]) h = T[2] + (h - T[2]) * .15; if (h < T[0]) h = T[0] - (T[0] - h) * .2;
      const t = performance.now(); if (t > g.lt) g.v = .6 * ((y - g.ly) / (t - g.lt)) + .4 * g.v; g.ly = y; g.lt = t; el.style.height = h + 'px';
    };
    const gata = () => {
      if (!g) return; const a = g; g = null; if (a.mod !== 'panou') return; el.classList.remove('trag');
      const { trepte: T, niv, setNiv } = R.current, v = performance.now() - a.lt > 90 ? 0 : a.v, h = el.offsetHeight - v * 190;
      const treapta = (y: number) => [0, 1, 2].reduce((b, i) => (Math.abs(T[i] - y) < Math.abs(T[b] - y) ? i : b), 0) as Niv;
      let n = treapta(h); if (Math.abs(n - niv) > 1 && treapta(el.offsetHeight) !== n) n = 1; // o mișcare iute mută doar o treaptă
      if (n === niv && Math.abs(el.offsetHeight - a.h) > 46) n = Math.max(0, Math.min(2, niv + (el.offsetHeight > a.h ? 1 : -1))) as Niv; // un gest clar mută măcar o treaptă
      el.style.height = T[n] + 'px'; if (n !== niv) setNiv(n);
    };
    const ts = (e: TouchEvent) => { if (e.touches.length === 1) jos(e.touches[0].clientX, e.touches[0].clientY, e.target as Element); else gata(); }, tm = (e: TouchEvent) => misc(e.touches[0].clientX, e.touches[0].clientY, e);
    const mm = (e: MouseEvent) => misc(e.clientX, e.clientY, e), mu = () => { removeEventListener('mousemove', mm); removeEventListener('mouseup', mu); gata(); };
    const md = (e: MouseEvent) => { if (!(e.target as Element).closest('.scr,.rg')) { jos(e.clientX, e.clientY, e.target as Element); addEventListener('mousemove', mm); addEventListener('mouseup', mu); } };
    el.addEventListener('touchstart', ts, { passive: true }); el.addEventListener('touchmove', tm, { passive: false }); el.addEventListener('touchend', gata); el.addEventListener('touchcancel', gata); el.addEventListener('mousedown', md);
    return () => mu();
  }, []);
  return <section ref={ref} class={`pa rig ${cls} n${niv}`} style={{ height: trepte[niv] + 'px' }}>
    <button class="maner" aria-label={niv ? 'Micșorează panoul, ca să vezi harta' : 'Deschide panoul'} onClick={() => setNiv(niv ? (niv - 1) as Niv : 1)}><i /></button>{children}</section>;
}
