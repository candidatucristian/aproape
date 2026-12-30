// Rigla: aceeași pe toate ecranele. Întâi măsoară minute, apoi metri. Partea galbenă plină e cât ai ales sau cât mai ai.
import { useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { useApare } from './misca';
const M = 20, INALT = 38;

export type Masura = { fel: 'min'; val: number; max: number; text: string } | { fel: 'drum'; ramas: number; total: number; /** în mers: fără cifre, mai subțire */ mers?: boolean };
interface Linie { x: number; mare: boolean; t?: string; a?: 'start' | 'middle' | 'end' }
const scara = (t: number): [number, number] => t <= 300 ? [10, 50] : t <= 700 ? [20, 100] : t <= 1500 ? [50, 250] : t <= 3200 ? [100, 500] : t <= 6500 ? [250, 1000] : t <= 15000 ? [500, 2000] : [1000, 5000];

function linii(m: Masura, w: number): { k: string; l: Linie[]; st: number; dr: number; X: number } {
  const W = w - 2 * M;
  if (m.fel === 'min') {
    const { val, max } = m, x = (v: number) => M + (W * v) / max, maj = max > 40 ? 20 : max > 20 ? 10 : 5, step = max > 40 ? 5 : 1, l: Linie[] = [];
    for (let i = 0; i <= max; i += step) l.push({ x: x(i), mare: i % maj === 0, ...(i % maj === 0 ? { t: String(i), a: i === 0 ? 'start' as const : i === max ? 'end' as const : 'middle' as const } : {}) });
    return { k: 'm' + max, l, st: 0, dr: w - x(Math.min(val, max)), X: x(Math.min(val, max)) };
  }
  const [step, maj] = scara(m.total), top = Math.max(step, Math.ceil(m.total / step) * step), x = (v: number) => M + W * (1 - v / top), l: Linie[] = [];
  for (let i = 0; i <= top; i += step) { const mare = i % maj === 0; l.push({ x: x(i), mare, ...(mare && x(i) > 30 && !m.mers ? { t: i === 0 ? '0 m' : i >= 1000 ? `${String(i / 1000).replace('.', ',')} km` : String(i), a: i === 0 ? 'end' as const : 'middle' as const } : {}) }); }
  const X = x(Math.min(m.ramas, top)); return { k: 'd' + top, l, st: X, dr: 0, X };
}
function Semne({ w, l, cls }: { w: number; l: Linie[]; cls: string }) {
  const ref = useApare<HTMLDivElement>(() => ({ k: [{ opacity: 0 }, { opacity: 1 }], ms: 320 }), () => ({ k: [{ opacity: 1 }, { opacity: 0 }], ms: 200 }));
  return <div ref={ref} class={'semne ' + cls}><svg width={w} height={INALT} viewBox={`0 0 ${w} ${INALT}`} aria-hidden="true">{l.map(i => <rect x={i.x - (i.mare ? 1 : .6)} y="0" width={i.mare ? 2 : 1.2} height={i.mare ? 14 : 8} />)}{l.map(i => i.t && <text x={i.x} y="30" text-anchor={i.a} dx={i.a === 'start' ? -1 : i.a === 'end' ? 1 : 0}>{i.t}</text>)}</svg></div>;
}

export function Rigla({ w, m, onVal, hist, c, children }: { w: number; m: Masura | null; onVal?: (v: number) => void; hist?: number[] | null; c?: string; children?: ComponentChildren }) {
  const tine = useRef<{ m: Masura; ico: ComponentChildren }>({ m: { fel: 'min', val: 10, max: 20, text: '10 min' }, ico: null }); if (m) tine.current = { m, ico: children };
  const q = m ?? tine.current.m, ico = m ? children : tine.current.ico, { k, l, st, dr, X } = linii(q, w), [mana, setMana] = useState(false);
  const ref = useRef<HTMLDivElement>(null), tr = useRef<{ x: number; y: number; on: boolean } | null>(null); // în lateral mută minutele, în jos trage panoul
  const min = q.fel === 'min' ? q : null, max = min?.max ?? 20, val = min?.val ?? 0;
  const set = (cx: number) => { const r = ref.current!.getBoundingClientRect(), v = Math.max(1, Math.min(max, Math.round(((cx - r.left - M) / (w - 2 * M)) * max))); if (v !== val) onVal!(v); };
  const h = hist && (() => { const b = Array(max).fill(0) as number[]; for (const t of hist) if (t < max) b[Math.floor(t)]++; const s = Math.max(1, ...b); return b.map(v => (v ? Math.max(.12, v / s) : 0)); })();
  const jum = ico ? 38 : 46, K = Math.max(jum, Math.min(w - jum, X));
  return (
    <div ref={ref} class={`rg${m ? '' : ' fara'}${onVal ? ' trage' : ''}${mana ? ' mana' : ''}${q.fel === 'drum' && q.mers ? ' mers' : ''}`} role={onVal ? 'slider' : undefined} aria-label={onVal ? 'Minute de mers' : undefined} aria-valuemin={onVal && 1} aria-valuemax={onVal && max} aria-valuenow={onVal && Math.round(val)} aria-valuetext={onVal && `${Math.round(val)} minute`} aria-hidden={!m || !onVal ? true : undefined} tabIndex={onVal ? 0 : undefined}
      onPointerDown={onVal && ((e: PointerEvent) => { tr.current = { x: e.clientX, y: e.clientY, on: false }; })}
      onPointerMove={onVal && ((e: PointerEvent) => { const t = tr.current; if (!t) return; const dx = Math.abs(e.clientX - t.x), dy = Math.abs(e.clientY - t.y); if (!t.on) { if (dy > 7 && dy > dx) { tr.current = null; return; } if (dx < 4) return; t.on = true; setMana(true); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } set(e.clientX); })}
      onPointerUp={onVal && ((e: PointerEvent) => { if (tr.current) set(e.clientX); tr.current = null; setMana(false); })} onPointerCancel={() => { tr.current = null; setMana(false); }}
      onKeyDown={onVal && ((e: KeyboardEvent) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) onVal(Math.max(1, Math.min(max, val + d))); })}>
      {h && <div class="hist" aria-hidden="true">{h.map((v, i) => <i style={{ left: M + ((w - 2 * M) * i) / max + 1 + 'px', width: (w - 2 * M) / max - 2 + 'px', transform: `scaleY(${v})`, background: c, opacity: i < val ? 1 : .3, '--i': i }} />)}</div>}
      <div class="banda"><Semne key={k} {...{ w, l }} cls="slab" /><div class="plina" style={{ clipPath: `inset(0 ${dr}px 0 ${st}px)` }}><Semne key={k} {...{ w, l }} cls="" /></div></div>
      <div class="kn" style={{ transform: `translateX(${K}px)`, '--v': X - K + 'px' }}><div class={ico ? 'ic' : ''}>{ico ?? min?.text}</div></div>
    </div>);
}
