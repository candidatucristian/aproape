// Locurile salvate de tine. Stau doar în telefon, nu ajung pe niciun server.
import { mem } from './mem';
import { toLL, toM, type P } from './graf';

export type FelSalvat = 'acasa' | 'serviciu' | 'alt';
export interface Salvat { id: string; fel: FelSalvat; n: string; /** lon, lat: rămân bune și dacă schimbăm harta */ ll: P; a: string; c: number; /** cum se numea locul când l-ai salvat, ca să-i arătăm insigna și în liste */ o?: string }
export const CULSV = ['#A8326E', '#0B8A55', '#E93C18', '#6A3FC4', '#B86E00'];
export const culoare = (s: Pick<Salvat, 'fel' | 'c'>) => (s.fel === 'acasa' ? '#1433E6' : s.fel === 'serviciu' ? '#12141C' : CULSV[s.c % CULSV.length]);
export const NUME: Record<FelSalvat, string> = { acasa: 'Acasă', serviciu: 'Serviciu', alt: '' };
export const initiala = (n: string) => ([...n.trim()][0] ?? '•').toLocaleUpperCase('ro');

export function citeste(): Salvat[] {
  try {
    const a = JSON.parse(mem.get('salvate') ?? '[]'); if (!Array.isArray(a)) return [];
    return a.filter(s => s && typeof s.id === 'string' && typeof s.n === 'string' && ['acasa', 'serviciu', 'alt'].includes(s.fel) && Array.isArray(s.ll) && s.ll.length === 2 && s.ll.every(Number.isFinite)).map(s => ({ id: s.id, fel: s.fel, n: s.n, ll: s.ll, a: String(s.a ?? ''), c: +s.c || 0, ...(s.o ? { o: String(s.o) } : {}) }));
  } catch { return []; }
}
/** întoarce lista nouă; false dacă telefonul nu ne lasă să păstrăm nimic (navigare privată) */
export function scrie(a: Salvat[]): boolean {
  const t = JSON.stringify(a); mem.set('salvate', t); if (a.length) navigator.storage?.persist?.().catch(() => {}); return mem.get('salvate') === t;
}
export const poz = (s: Salvat): P => toM(s.ll[0], s.ll[1]);
export function nou(a: Salvat[], fel: FelSalvat, n: string, p: P, adresa: string, o = ''): Salvat[] {
  const s: Salvat = { id: Date.now().toString(36), fel, n: fel === 'alt' ? n.trim() || 'Loc salvat' : NUME[fel], ll: toLL(p).map(v => Math.round(v * 1e6) / 1e6) as P, a: adresa, c: a.filter(x => x.fel === 'alt').length, ...(o ? { o } : {}) };
  // Acasă și Serviciu sunt câte unul singur: cel nou îl înlocuiește pe cel vechi
  return ordine([...a.filter(x => fel === 'alt' || x.fel !== fel), s]);
}
const R: Record<FelSalvat, number> = { acasa: 0, serviciu: 1, alt: 2 };
export const ordine = (a: Salvat[]) => [...a].sort((x, y) => R[x.fel] - R[y.fel]);
