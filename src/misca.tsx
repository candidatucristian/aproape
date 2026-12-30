// Mișcarea din aplicație: cum intră și cum ies ecranele, foile, mesajele. Numai poziție și transparență, ca să meargă lin pe telefon.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren, RefObject } from 'preact';

const putin = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)');
/** telefonul cere mai puțină mișcare (Setări, Accesibilitate) */
export const linistit = () => !!putin?.matches;
export const LIN = 'cubic-bezier(.22,1,.36,1)', IESE = 'cubic-bezier(.4,0,.9,.5)', SARE = 'cubic-bezier(.3,1.45,.45,1)';
/** aceeași curbă ca LIN, pentru cameră și pentru ce desenăm noi cadru cu cadru */
export const lin = (t: number) => 1 - (1 - t) ** 3.4;

/** Arc: pleacă cu viteza degetului (px/ms) și se așază lin după `d` pixeli. Browserul îl joacă singur, pe placa grafică. */
export function arc(d: number, v: number): { ms: number; e: string } | null {
  if (linistit() || Math.abs(d) < 1 || typeof CSS === 'undefined' || !CSS.supports('transition-timing-function', 'linear(0,1)')) return null;
  const k = 210, c = 2 * Math.sqrt(k) * .84, dt = 1 / 240, p: string[] = []; let x = 0, u = Math.max(-14, Math.min(14, (v * 1000) / d)), i = 0;
  for (; i < 220; i++) { if (i % 4 === 0) p.push(x.toFixed(4)); u += (k * (1 - x) - c * u) * dt; x += u * dt; if (i > 40 && Math.abs(1 - x) < .0015 && Math.abs(u) < .03) break; }
  return { ms: Math.round((p.length * 4 * dt) * 1000), e: `linear(${p.join(',')},1)` };
}
export interface Miscare { k: Keyframe[]; ms: number; e?: string; d?: number }
/** cât timp nu e null, ecranele se schimbă fără mișcare (telefonul tocmai a făcut el animația de „înapoi”) */
let taie = false;
export const faraMiscare = () => { taie = true; setTimeout(() => { taie = false; }, 80); };
export function joaca(el: Element, m: Miscare): Animation | null {
  if (!el.animate || taie) return null;
  const k = linistit() ? m.k.map(({ transform: _, ...x }) => x) : m.k;
  return el.animate(k, { duration: linistit() ? Math.min(m.ms, 160) : m.ms, delay: linistit() ? 0 : m.d ?? 0, easing: m.e ?? LIN, fill: 'backwards' });
}

/** Elementul intră cu `intra`; când dispare din pagină mai stă o clipă, cât să iasă frumos. */
export function useApare<T extends HTMLElement>(intra: () => Miscare | null, iese: () => Miscare | null): RefObject<T | null> {
  const ref = useRef<T>(null), F = useRef({ intra, iese }); F.current = { intra, iese };
  useLayoutEffect(() => {
    const el = ref.current!, a = F.current.intra(); if (a) joaca(el, a);
    return () => {
      const p = el.parentElement, scr = [el, ...el.querySelectorAll<HTMLElement>('.scr')].map(s => [s, s.scrollTop] as const), m = F.current.iese(); if (!p || !m) return;
      queueMicrotask(() => {
        if (!p.isConnected || el.isConnected) return;
        el.inert = true; el.setAttribute('aria-hidden', 'true'); el.classList.add('pleaca'); p.appendChild(el); for (const [s, t] of scr) if (t) s.scrollTop = t;
        const an = joaca(el, m), gata = () => el.remove(); if (!an) return gata(); an.addEventListener('finish', gata); an.addEventListener('cancel', gata); setTimeout(gata, m.ms + 200);
      });
    };
  }, []);
  return ref;
}
export const urca = (px = 24, ms = 420, d = 0): Miscare => ({ k: [{ opacity: 0, transform: `translateY(${px}px)` }, { opacity: 1, transform: 'none' }], ms, d });
export const coboara = (px = 18, ms = 180): Miscare => ({ k: [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateY(${px}px)` }], ms, e: IESE });

/** un element care apare și dispare cu o mișcare scurtă */
export function Apare({ cls, intra = urca(), iese = coboara(), children, ...rest }: { cls: string; intra?: Miscare; iese?: Miscare | null; children: ComponentChildren; [k: string]: any }) {
  const ref = useApare<HTMLDivElement>(() => intra, () => iese); return <div ref={ref} class={cls} {...rest}>{children}</div>;
}

/** încotro ne mișcăm între ecrane: 1 = mai departe, -1 = înapoi, 0 = pe loc */
export const sens = { v: 0 as -1 | 0 | 1 };
/** Conținutul unui ecran, în panou: cel vechi alunecă afară, cel nou intră din partea în care mergem. */
export function Ecranul({ cls = '', scr = 0, children }: { cls?: string; scr?: number; children: ComponentChildren }) {
  const ref = useApare<HTMLDivElement>(
    () => (sens.v ? { k: [{ opacity: 0, transform: `translateX(${sens.v * 44}px)` }, { opacity: 1, transform: 'none' }], ms: 440, d: 40 } : urca(20, 440, 40)),
    () => ({ k: [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: sens.v ? `translateX(${sens.v * -30}px)` : 'translateY(8px)' }], ms: 150, e: IESE }));
  useLayoutEffect(() => { const s = scr ? ref.current!.querySelector('.scr') : null; if (s) s.scrollTop = scr; }, []);
  return <div ref={ref} class={'ecran ' + cls}>{children}</div>;
}

/** Foaia care urcă de jos, cu fundalul întunecat puțin. O tragi în jos ca s-o închizi. */
export function Foita({ cls, nume, inchide, children }: { cls: string; nume: string; inchide: () => void; children: ComponentChildren }) {
  const v = useApare<HTMLDivElement>(() => ({ k: [{ opacity: 0 }, { opacity: 1 }], ms: 260 }), () => ({ k: [{ opacity: 1 }, { opacity: 0 }], ms: 240 })), jos = useRef(0);
  const s = useApare<HTMLElement>(() => ({ k: [{ transform: 'translateY(100%)' }, { transform: 'none' }], ms: 460 }), () => ({ k: [{ transform: `translateY(${jos.current}px)` }, { transform: 'translateY(105%)' }], ms: 260, e: 'cubic-bezier(.4,.1,.7,.6)' }));
  const I = useRef(inchide); I.current = inchide;
  useLayoutEffect(() => {
    const el = s.current!; let y0 = 0, x0 = 0, t0 = 0, mod = 0;
    const ts = (e: TouchEvent) => { mod = e.touches.length === 1 && !(e.target as Element).closest('input,.hs') ? 1 : 0; y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = performance.now(); };
    const tm = (e: TouchEvent) => { if (!mod) return; const dy = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0; if (mod === 1) { if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return; mod = dy > Math.abs(dx) && el.scrollTop <= 0 ? 2 : 0; if (!mod) return; } if (e.cancelable) e.preventDefault(); jos.current = Math.max(0, dy); el.style.transform = `translateY(${jos.current}px)`; };
    const te = () => { if (mod !== 2) return; mod = 0; const d = jos.current; el.style.transform = ''; if (d > 110 || (d > 34 && d / (performance.now() - t0) > .55)) return I.current(); jos.current = 0; joaca(el, { k: [{ transform: `translateY(${d}px)` }, { transform: 'none' }], ms: 300 }); };
    el.addEventListener('touchstart', ts, { passive: true }); el.addEventListener('touchmove', tm, { passive: false }); el.addEventListener('touchend', te); el.addEventListener('touchcancel', te);
  }, []);
  return <><div ref={v} class="voal" onClick={inchide} /><section ref={s} class={'foita ' + cls} role="dialog" aria-modal="true" aria-label={nume}><i class="prinde" aria-hidden="true" />{children}</section></>;
}

/** Mesajul scurt de sus. Stă cât să-l citești, apoi pleacă singur; îl poți și atinge. */
export function Mesaj({ children, inchide, cls = '' }: { children: ComponentChildren; inchide?: () => void; cls?: string }) {
  const ref = useApare<HTMLDivElement>(() => ({ k: [{ opacity: 0, transform: 'translateY(-16px) scale(.96)' }, { opacity: 1, transform: 'none' }], ms: 380, e: SARE }), () => ({ k: [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-12px) scale(.97)' }], ms: 200, e: IESE }));
  return <div ref={ref} class={'toast ' + cls} role="status" onClick={inchide}>{children}</div>;
}

/** Butoane alăturate, cu o plăcuță care alunecă pe cel ales. */
export function useAlune(k: unknown): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null), [prima, setPrima] = useState(true);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return; const pune = () => { const b = el.querySelector<HTMLElement>('.on'), i = el.querySelector<HTMLElement>('.al'); if (!i) return; i.style.opacity = b ? '1' : '0'; if (!b) return; i.style.width = b.offsetWidth + 'px'; i.style.transform = `translateX(${b.offsetLeft}px)`; };
    const i = el.querySelector<HTMLElement>('.al'); if (prima && i) { i.style.transition = 'none'; pune(); i.offsetWidth; i.style.transition = ''; setPrima(false); } else pune();
    const o = new ResizeObserver(pune); o.observe(el); return () => o.disconnect();
  }, [k]);
  return ref;
}
