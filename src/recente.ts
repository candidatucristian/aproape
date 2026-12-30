// Ce ai căutat de curând. Stă doar în telefon, ca și locurile salvate.
import { dist, toLL, toM, type P } from './graf';
import type { Baza, Loc } from './date';
import { mem } from './mem';

export interface Recent { n: string; a: string; /** ce fel de loc e, ca să-l regăsim cu tot cu telefon și linii */ f: string; ll: P }
const pe = (x: Loc) => x.loc ?? x.pts[0];
export function recente(): Recent[] {
  try { const a = JSON.parse(mem.get('recente') ?? '[]'); return Array.isArray(a) ? a.filter(r => r && typeof r.n === 'string' && typeof r.f === 'string' && Array.isArray(r.ll) && r.ll.length === 2 && r.ll.every(Number.isFinite)).slice(0, 6) : []; } catch { return []; }
}
export function tineMinte(x: Loc) {
  const r: Recent = { n: x.n, a: x.a || x.text || '', f: x.sub, ll: toLL(pe(x)).map(v => Math.round(v * 1e6) / 1e6) as P };
  mem.set('recente', JSON.stringify([r, ...recente().filter(q => q.n !== r.n || q.f !== r.f)].slice(0, 6)));
}
export const uitaRecente = () => mem.set('recente', '[]');
export function regaseste(b: Baza, r: Recent): Loc {
  const p = toM(...r.ll), x = r.f ? [b.statii, b.repere, b.locuri].flatMap(a => a.filter(x => x.n === r.n && x.sub === r.f)).find(x => dist(pe(x), p) < 60) : null;
  return x ?? b.punct('q' + r.ll.join(), p, r.n, r.a);
}
