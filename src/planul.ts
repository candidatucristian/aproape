// „De unde, până unde”: un drum între două puncte alese, cu orice mod de a merge. Nu schimbă locul în care ești.
import type { Baza, Loc } from './date';
import { PAS, dist, type Field, type P, type Path } from './graf';
import type { DrumAuto } from './masina';
import type { Fel, Plan } from './mod';
import type { Ales, Calatorie, FelStatie, StatieDe } from './transport';

/** cu ce mergi: '' = orice transport, combinat cum e mai repede */
export type Cu = Ales | 'jos' | 'auto';
export const CU: Cu[] = ['', 'b', 't', 'm', 'jos', 'auto'];
export const felDin = (c: Cu): Fel => (c === 'jos' || c === 'auto' ? c : 'tr');
export const alesDin = (c: Cu): Ales => (c === 'jos' || c === 'auto' ? '' : c);

/** punctul din care pleci dintr-un loc cu mai multe intrări: cel dinspre destinație */
export function pornire(x: Loc, spre: Loc | null): P {
  if (!x.pts.length) return x.loc!; if (!spre || x.pts.length === 1) return x.pts[0];
  const t = spre.pts[0] ?? spre.loc!; return x.pts.reduce((a, p) => (dist(p, t) < dist(a, t) ? p : a));
}

/** Totul despre drumul dintre două puncte. Fiecare mod se calculează abia când e nevoie de el, apoi se ține minte. */
export class Traseul {
  readonly f: Field | null; readonly jos: Path | null; readonly cand = new Date();
  private tr = new Map<Ales, Calatorie[]>(); private st = new Map<FelStatie, StatieDe | null>(); private _auto?: DrumAuto | null; private _ies?: Map<number, number>;
  constructor(private baza: Baza, readonly de: P, readonly la: Loc) { this.f = baza.campDin(de); this.jos = this.f && baza.traseuDin(this.f, la); }
  /** pornești și ajungi în același loc */
  get aici() { return this.la.pts.some(p => dist(p, this.de) < 25); }
  get auto(): DrumAuto | null { return (this._auto ??= this.baza.auto?.traseu(this.de, this.la.pts) ?? null); }
  calatorii(a: Ales): Calatorie[] {
    let r = this.tr.get(a); if (r) return r; const { baza, f, jos } = this; if (!baza.tr || !f) return [];
    r = baza.tr.cauta(baza, f, this.la, this.cand, a); if (jos) r = r.filter(c => c.mers < jos.len * .9); this.tr.set(a, r); return r;
  }
  /** cea mai apropiată stație de felul ăsta, cu tot ce oprește acolo */
  statie(a: FelStatie): StatieDe | null {
    const { baza, f } = this; if (!baza.tr || !f) return null; if (this.st.has(a)) return this.st.get(a)!;
    this._ies ??= baza.tr.iesiri(baza, this.la, '', Math.min(800, (this.jos?.len ?? Infinity) * .5)); const s = baza.tr.langa(f, a, this.cand, this._ies); this.st.set(a, s); return s;
  }
  plan(c: Cu): Plan { return { jos: this.jos, auto: this.auto, tr: felDin(c) === 'tr' ? this.calatorii(alesDin(c)) : [] }; }
  min(c: Cu, i = 0): number | null { return c === 'jos' ? (this.jos ? this.jos.len / PAS : null) : c === 'auto' ? (this.auto ? this.auto.sec[this.auto.sec.length - 1] / 60 : null) : this.calatorii(c)[i]?.min ?? null; }
}
