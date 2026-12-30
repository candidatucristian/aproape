// Repere pe drum: „la dreapta, la Mega Image”. Oamenii se orientează mai ușor după ce văd decât după metri,
// așa că lângă fiecare cotitură caut un loc cu firmă mare sau o clădire cunoscută. Totul se face în telefon.
import type { Loc } from './date';
import { nearest, type P, type Path } from './graf';
import { punct, type Pas } from './ghid';

export interface Semn { /** „la Mega Image”, „după farmacia Catena” */ t: string; n: string; x: Loc; /** unde e, exact */ p: P }
interface Cand { p: P; n: string; w: number; r: number; x: Loc }

/** firmele care se văd de pe stradă: primul cuvânt din nume → cum îi spunem și cât de ușor se vede */
const F: Record<string, [string, number, RegExp?]> = {
  mega: ['Mega Image', .95, /^mega image/i], profi: ['Profi', .9], lidl: ['Lidl', 1], kaufland: ['Kaufland', 1], carrefour: ['Carrefour', .92], auchan: ['Auchan', .92], myauchan: ['Auchan', .85], penny: ['Penny', .92], dedeman: ['Dedeman', 1], ikea: ['IKEA', 1], decathlon: ['Decathlon', .95], pepco: ['Pepco', .78], dm: ['dm', .74],
  banca: ['Banca Transilvania', .88, /^banca transilvania/i], bcr: ['BCR', .88], brd: ['BRD', .88], raiffeisen: ['Raiffeisen', .85], unicredit: ['UniCredit', .82], ing: ['ING', .76, /^ing (bank|office)|^ing$/i], cec: ['CEC Bank', .84, /^cec bank/i],
  petrom: ['benzinăria Petrom', 1], omv: ['benzinăria OMV', 1], mol: ['benzinăria MOL', 1], rompetrol: ['benzinăria Rompetrol', 1], lukoil: ['benzinăria Lukoil', 1], socar: ['benzinăria Socar', 1],
  dr: ['farmacia Dr. Max', .86, /^dr\.? ?max/i], help: ['farmacia Help Net', .86, /^help net/i], sensiblu: ['farmacia Sensiblu', .86], catena: ['farmacia Catena', .88], farmacia: ['farmacia', .84, /^farmacia (tei|catena|dona|dr\.? ?max|help net)\b/i],
  mcdonald: ['McDonald’s', 1], kfc: ['KFC', .97], burger: ['Burger King', .92, /^burger king/i], pizza: ['Pizza Hut', .82, /^pizza hut(?! del)/i], subway: ['Subway', .76, /^subway/i], popeyes: ['Popeyes', .78], taco: ['Taco Bell', .78, /^taco bell/i], dristor: ['Dristor Kebap', .78, /^dristor (kebap|doner)/i], simigeria: ['simigeria Luca', .74, /^simigeria luca/i],
  starbucks: ['Starbucks', .84], '5': ['5 to go', .66, /^5 to go/i],
};
const FARMACII: Record<string, string> = { tei: 'Tei', catena: 'Catena', dona: 'Dona', dr: 'Dr. Max', help: 'Help Net' };
/** locurile mai mici au nevoie de un cuvânt în față, ca să știi ce cauți cu ochii */
const FEL: Record<string, [string, number]> = { fa: ['farmacia', .8], bn: ['', .74], ma: ['', .9], ff: ['', .6], re: ['restaurantul', .62], pa: ['patiseria', .6], ca: ['cafeneaua', .6], ba: ['barul', .54], mi: ['magazinul', .56] };
const ARE = /farmaci|restaurant|cofet|patiser|brut[aă]ri|gelateri|simiger|coffee|cafe|caf[eé]|pub\b|\bbar\b|bistro|bakery|pizz|teras|market|magazin|shop|mall|bank|banca|delic/i;
function firma(x: Loc): [string, number] | null { return firmaMare(x) ?? firmaMica(x); }
function firmaMica(x: Loc): [string, number] | null {
  const f = FEL[x.sub]; if (!f || x.n.length > 24 || x.n.length < 3 || !/^[\p{L}\d][\p{L}\d .&’'-]+$/u.test(x.n) || /\d{2}|bucure|s\.?r\.?l|office|delivery/i.test(x.n)) return null;
  return [!f[0] ? x.n : ARE.test(x.n) ? (/^(farmacia|cofet[aă]ria|patiseria|br[au]t[aă]ria|simigeria|gelateria|terasa|restaurantul)\b/i.test(x.n) ? x.n[0].toLowerCase() + x.n.slice(1) : x.n.replace(/^Restaurant /, 'restaurantul ')) : `${f[0]} ${x.n}`, f[1]];
}
function firmaMare(x: Loc): [string, number] | null {
  const k = x.n.toLowerCase().split(/[ .’'`-]/, 1)[0], f = F[k]; if (!f || (f[2] && !f[2].test(x.n))) return null;
  return [k === 'farmacia' ? 'farmacia ' + FARMACII[x.n.toLowerCase().split(/[ .]+/)[1]] : f[0], f[1]];
}

const C = 60, cheie = (x: number, y: number) => Math.round(x / C) * 4096 + Math.round(y / C);
export class Semne {
  private grila = new Map<number, Cand[]>(); private mari: Cand[] = [];
  constructor(locuri: Loc[], statii: Loc[], repere: Loc[]) {
    const pune = (c: Cand) => { const k = cheie(c.p[0], c.p[1]), a = this.grila.get(k); if (a) a.push(c); else this.grila.set(k, [c]); };
    for (const x of locuri) { const f = firma(x); if (f) pune({ p: x.pts[0], n: f[0], w: f[1], r: 0, x }); }
    for (const x of statii) for (const p of x.pts) pune({ p, n: (x.mod === 'm' ? 'metroul ' : 'stația ') + x.n, w: x.mod === 'm' ? .96 : .58, r: 0, x });
    // la clădirile mari contează marginea, nu mijlocul; la parcuri, intrările
    for (const x of repere) { const parc = x.sub === 'pr', c = { n: x.n, w: 1.08, r: parc ? 0 : Math.min(70, (x.mare ?? 0) / 2), x }; if (parc) for (const p of x.pts) pune({ ...c, p, w: .9 }); else pune({ ...c, p: x.loc! }); this.mari.push({ ...c, p: x.loc! }); }
  }
  private langa(p: P, raza: number): Cand[] {
    const o: Cand[] = [], n = Math.ceil(raza / C), a = Math.round(p[0] / C), b = Math.round(p[1] / C);
    for (let i = a - n; i <= a + n; i++) for (let j = b - n; j <= b + n; j++) { const g = this.grila.get(i * 4096 + j); if (g) o.push(...g); } return o;
  }
  /** cel mai bun reper pentru o cotitură; `de` = metrul de la care mergi drept spre ea */
  laCotitura(path: Path, at: number, de: number, fara = '', auto = false, spus?: Set<string>): Semn | null {
    const T = punct(path, at), I = punct(path, Math.max(de, at - 28)), l = Math.hypot(T[0] - I[0], T[1] - I[1]); if (l < 4) return null;
    const u: P = [(T[0] - I[0]) / l, (T[1] - I[1]) / l], R = auto ? 60 : 44, cand = this.langa(T, R + 70); let bun: Semn | null = null, sc = auto ? .5 : .36;
    for (const c of cand) {
      if (c.x.id === fara || spus?.has(c.x.id) || (auto && c.w < .85)) continue; const dx = c.p[0] - T[0], dy = c.p[1] - T[1], d = Math.max(0, Math.hypot(dx, dy) - c.r); if (d > R) continue;
      const m = dx * u[0] + dy * u[1], s = Math.sign(m) * Math.max(0, Math.abs(m) - c.r * .7), loc = s < -22 ? 'după ' : s > 18 ? 'înainte de ' : 'la ';
      if (s > 34 || (s > 18 && c.w < .9) || (c.w < .7 && (loc !== 'la ' || d > 26)) || (s < -22 && at - de < -s)) continue;
      const v = c.w * (loc === 'la ' ? 1 : loc === 'după ' ? .86 : .74) * (1 - .55 * (d / R)); if (v <= sc) continue;
      // dacă treci întâi pe lângă altul la fel, ai coti prea devreme
      if (this.maiDevreme(path, c, de, at)) continue;
      sc = v; bun = { t: loc + c.n, n: c.n, x: c.x, p: c.p };
    }
    return bun;
  }
  private maiDevreme(path: Path, c: Cand, de: number, at: number): boolean {
    for (let s = at - 50; s > Math.max(de, at - 700); s -= 50) for (const q of this.langa(punct(path, s), 45)) if (q.n === c.n && q !== c && Math.hypot(q.p[0] - c.p[0], q.p[1] - c.p[1]) > 40 && nearest(path.pts, q.p).off < 45) return true;
    return false;
  }
  /** clădirile cunoscute pe lângă care treci, în ordinea drumului */
  peDrum(path: Path, fara = ''): { at: number; x: Loc }[] {
    const o: { at: number; x: Loc }[] = []; if (path.pts.length < 2) return o;
    for (const c of this.mari) { if (c.x.id === fara) continue; let q = nearest(path.pts, c.p), d = q.off - c.r; if (c.x.sub === 'pr') for (const p of c.x.pts) { const z = nearest(path.pts, p); if (z.off < d) { q = z; d = z.off; } } if (d < 55) o.push({ at: q.at, x: c.x }); }
    return o.sort((a, b) => a.at - b.at);
  }
  /** pune lângă fiecare pas reperul lui */
  pune(path: Path, pasi: Pas[], fara = '', auto = false): Pas[] {
    const drum = this.peDrum(path, fara), spus = new Set<string>();
    pasi.forEach((p, i) => {
      if (i && p.dir !== 'sosire' && p.dir !== 'inainte' && p.dir !== 'intoarce') { const s = this.laCotitura(path, p.at, pasi[i - 1].at, fara, auto, spus); if (s) { p.semn = s; spus.add(s.x.id); } }
      const pana = p.at + p.len, t = drum.filter(d => d.at > p.at + 15 && d.at < pana - 25 && !spus.has(d.x.id) && pasi[i + 1]?.semn?.x.id !== d.x.id).sort((a, b) => (b.x.mare ?? 0) - (a.x.mare ?? 0))[0];
      if (t) { p.treci = { at: t.at, n: t.x.n }; spus.add(t.x.id); }
    });
    return pasi;
  }
}
