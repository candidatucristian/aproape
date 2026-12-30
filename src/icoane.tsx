import type { Dir } from './ghid';
import MINI from './mini.json';
import { cale } from './date';
const raw = import.meta.glob(['/node_modules/@phosphor-icons/core/assets/fill/{fork-knife,basket,train-simple,tram,bus,car,house,briefcase,star,trash,pencil-simple,navigation-arrow,download-simple,check-circle,first-aid,bank,gas-pump,person-simple-walk,phone,globe-simple,play,map-pin,gps-fix,path,warning,magnifying-glass,road-horizon,stack,clock-counter-clockwise,arrow-u-up-left,hand-tap,flag-checkered,arrows-down-up,shuffle}-fill.svg', '/node_modules/@phosphor-icons/core/assets/bold/star-bold.svg'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const G: Record<string, string> = {};
for (const [k, v] of Object.entries(raw)) G[k.split('/').pop()!.replace(/(-fill)?\.svg$/, '')] = v.replace(/^[\s\S]*?<svg[^>]*>/, '').replace('</svg>', '');
export const Ico = ({ n, s = 24, c }: { n: string; s?: number; c?: string }) => <svg width={s} height={s} viewBox="0 0 256 256" fill="currentColor" style={c ? { color: c } : undefined} aria-hidden="true" dangerouslySetInnerHTML={{ __html: G[n] ?? '' }} />;
const POZE = new Map(MINI.chei.map((k, i) => [k, i])), RAND = Math.ceil(MINI.chei.length / MINI.col);
/** foaia cu poze mici se descarcă o singură dată, din prima clipă, și o folosesc și listele, și harta */
export const foaieMini: Promise<Blob | null> = typeof document === 'undefined' ? Promise.resolve(null) : fetch(cale('sprite/mini.webp')).then(r => (r.ok ? r.blob() : null), () => null).then(b => { document.documentElement.style.setProperty('--mini', `url(${b ? URL.createObjectURL(b) : new URL(cale('sprite/mini.webp'), location.href).href})`); return b; });
/** o poză mică (clădire faimoasă sau categorie), decupată din sprite/mini.webp */
export const Mini = ({ k, s }: { k: string; s: number }) => { const i = POZE.get(k === 'c-vaz' ? 'ateneu' : k) ?? 0; return <i class="mini" aria-hidden="true" style={{ width: s + 'px', height: s + 'px', backgroundSize: `${MINI.col * s}px ${RAND * s}px`, backgroundPosition: `${-(i % MINI.col) * s}px ${-Math.floor(i / MINI.col) * s}px` }} />; };
export const Caret = ({ sus }: { sus?: boolean }) => <svg class="ct" width="14" height="9" viewBox="0 0 14 9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={sus ? 'M1.500 7.500 7 2l5.500 5.500' : 'M1.500 1.500 7 7l5.500-5.500'} /></svg>;
export const Inainte = () => <svg class="ct" width="9" height="14" viewBox="0 0 9 14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.500 1.500 7 7l-5.500 5.500" /></svg>;
export const Inapoi = () => <svg width="26" height="22" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 2 2 11l9 9M2 11h22" /></svg>;
export const Inchide = () => <svg width="20" height="20" viewBox="0 0 20 20" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="m3 3 14 14M17 3 3 17" /></svg>;
export const Lupa = () => <svg width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="6.800" /><path d="m14.200 14.200 5 5" /></svg>;
export const Sageata = ({ dir, s }: { dir: Dir; s: number }) => {
  const p = { width: s, height: s, viewBox: '0 0 64 64', fill: 'none', stroke: 'currentColor', 'stroke-width': 9.5, 'stroke-linejoin': 'round' as const, 'aria-hidden': true };
  if (dir === 'stanga' || dir === 'dreapta') return <svg {...p} style={dir === 'dreapta' ? { transform: 'scaleX(-1)' } : undefined}><path d="M50 62V32a8 8 0 0 0-8-8H12" /><path d="M27 7 10 24l17 17" stroke-linecap="round" /></svg>;
  if (dir === 'intoarce') return <svg {...p}><path d="M48 60V26a14 14 0 0 0-28 0v24" /><path d="M6 38 20 52l14-14" stroke-linecap="round" /></svg>;
  if (dir === 'giratoriu') return <svg {...p} stroke-width={8.5}><path d="M32 63V50" /><circle cx="32" cy="35" r="14" /><path d="M46 32c0-9 3-13 11-19" /><path d="M42 9h17v17" stroke-linecap="round" /></svg>;
  if (dir === 'sosire') return <svg {...p} fill="currentColor" stroke="none"><path d="M32 4a21 21 0 0 0-21 21c0 15 21 36 21 36s21-21 21-36A21 21 0 0 0 32 4Zm0 29a8 8 0 1 1 0-16 8 8 0 0 1 0 16Z" /></svg>;
  const r = dir === 'usor-stanga' ? -42 : dir === 'usor-dreapta' ? 42 : 0;
  return <svg {...p} style={r ? { transform: `rotate(${r}deg)` } : undefined}><path d="M32 62V11" /><path d="M12 29 32 9l20 20" stroke-linecap="round" /></svg>;
};
export const Logo = ({ s }: { s: number }) => <svg width={s} height={s} viewBox="0 0 100 100" aria-hidden="true"><g fill="#fff"><circle cx="50" cy="29.500" r="13.500" /><path d="M39.500 45.500h21c1.800 0 3 1.300 3 2.900s-1.200 2.800-3 2.800h-1.900c.8 8.800 3.700 15 8.700 19.300 2.300 2 3.700 3.600 3.700 6.300v1.700H29v-1.700c0-2.700 1.400-4.300 3.700-6.300 5-4.300 7.900-10.500 8.700-19.300h-1.900c-1.800 0-3-1.200-3-2.800s1.200-2.900 3-2.900Z" /></g></svg>;
/** acul busolei: vârful roșu arată nordul */
export const Ac = ({ on }: { on: boolean }) => <svg class="acb" width="27" height="27" viewBox="0 0 27 27" aria-hidden="true"><circle cx="13.5" cy="13.500" r="12" fill="none" stroke="currentColor" stroke-width="2" opacity={on ? .9 : .28} /><path d="M13.500 3.500 17 13.500h-7Z" fill="#E93C18" /><path d="M13.500 23.500 10 13.500h7Z" fill="currentColor" opacity=".75" /></svg>;
