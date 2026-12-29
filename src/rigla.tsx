// Rigla: același element pe toate ecranele. Întâi măsoară minute, apoi metri.
import { useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
const M = 20;
const Bara = ({ x, mare, on }: { x: number; mare: boolean; on: boolean }) => <rect x={x - (mare ? 1 : .6)} y="0" width={mare ? 2 : 1.2} height={mare ? 15 : 8} class={on ? 'on' : 'of'} />;

export function Rigla({ w, val, max = 20, onVal, hist, c, fix }: { w: number; val: number; max?: number; onVal?: (v: number) => void; hist?: number[]; c?: string; fix?: string }) {
  const W = w - 2 * M, x = (v: number) => M + (W * v) / max, ref = useRef<HTMLDivElement>(null), tr = useRef<{ x: number; y: number; on: boolean } | null>(null), // în lateral mută minutele, în jos trage panoul
    maj = max > 40 ? 20 : max > 20 ? 10 : 5, step = max > 40 ? 5 : 1;
  const set = (cx: number) => { const r = ref.current!.getBoundingClientRect(); const v = Math.max(1, Math.min(max, Math.round(((cx - r.left - M) / W) * max))); if (v !== val) onVal!(v); };
  const h = hist && (() => { const b = Array(max).fill(0); for (const t of hist) if (t < max) b[Math.floor(t)]++; const m = Math.max(1, ...b); return b.map(v => (v ? Math.max(4, (v / m) * 32) : 0)); })();
  const ticks = []; for (let i = 0; i <= max; i += step) ticks.push(i);
  return (
    <div ref={ref} class={'rg' + (onVal ? ' trage' : '') + (hist ? ' hist' : '')} role={onVal ? 'slider' : undefined} aria-label={onVal ? 'Minute de mers' : undefined} aria-valuemin={1} aria-valuemax={max} aria-valuenow={Math.round(val)} aria-valuetext={`${Math.round(val)} minute`} tabIndex={onVal ? 0 : undefined}
      onPointerDown={onVal && (e => { tr.current = { x: e.clientX, y: e.clientY, on: false }; })}
      onPointerMove={onVal && (e => { const t = tr.current; if (!t) return; const dx = Math.abs(e.clientX - t.x), dy = Math.abs(e.clientY - t.y); if (!t.on) { if (dy > 7 && dy > dx) { tr.current = null; return; } if (dx < 4) return; t.on = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } set(e.clientX); })}
      onPointerUp={onVal && (e => { if (tr.current) set(e.clientX); tr.current = null; })} onPointerCancel={() => { tr.current = null; }}
      onKeyDown={onVal && (e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) onVal(Math.max(1, Math.min(max, val + d))); })}>
      <svg width={w} height="92" viewBox={`0 -56 ${w} 92`} aria-hidden="true">
        {h && h.map((v, i) => v ? <rect x={x(i) + 1} y={-v} width={W / max - 2} height={v} fill={c} opacity={i < val ? 1 : .28} /> : null)}
        <rect x="0" y="0" width={x(val)} height="4" class="on" />
        {ticks.map(i => <><Bara x={x(i)} mare={i % maj === 0} on={i <= val} />{i % maj === 0 && <text x={x(i)} y="31" text-anchor={i === 0 ? 'start' : i === max ? 'end' : 'middle'} dx={i === 0 ? -1 : i === max ? 1 : 0} class={i <= val ? 'on' : 'of'}>{i}</text>}</>)}
      </svg>
      <div class="kn" style={{ left: Math.max(44, Math.min(w - 44, x(val))) + 'px', '--v': x(val) - Math.max(44, Math.min(w - 44, x(val))) + 'px' }}>{fix ?? `${val} min`}</div>
    </div>);
}

const scara = (t: number): [number, number] => t <= 300 ? [10, 50] : t <= 700 ? [20, 100] : t <= 1500 ? [50, 250] : t <= 3200 ? [100, 500] : t <= 6500 ? [250, 1000] : [500, 2000];
/** Drumul rămas, în metri. Se scurtează pe măsură ce mergi. */
export function Drum({ w, total, ramas, children }: { w: number; total: number; ramas: number; children: ComponentChildren }) {
  const [step, maj] = scara(total), top = Math.ceil(total / step) * step, W = w - 2 * M, x = (v: number) => M + W * (1 - v / top), t = [];
  for (let i = 0; i <= top; i += step) t.push(i);
  const X = x(Math.min(ramas, top)), k = Math.max(38, Math.min(w - 38, X));
  return (
    <div class="rg">
      <svg width={w} height="92" viewBox={`0 -56 ${w} 92`} aria-hidden="true">
        <rect x={X} y="0" width={w - M - X} height="4" class="on" />
        {t.map(i => { const m = i % maj === 0, on = i <= ramas + .5; return <><Bara x={x(i)} mare={m} on={on} />{m && x(i) > 30 && <text x={x(i)} y="31" text-anchor={i === 0 ? 'end' : 'middle'} dx={i === 0 ? 1 : 0} class={on ? 'on' : 'of'}>{i === 0 ? '0 m' : i >= 1000 ? `${String(i / 1000).replace('.', ',')} km` : i}</text>}</>; })}
      </svg>
      <div class="kn ic" style={{ left: k + 'px', '--v': X - k + 'px' }}>{children}</div>
    </div>);
}
