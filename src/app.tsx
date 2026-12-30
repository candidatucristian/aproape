import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Bara, Cautare, type Capat, type ModBara } from './bara';
import { CATS, DEMO, cale, catOf, minute, type Baza, type Cat, type Loc } from './date';
import { Locul, Lista, Min, Sosire, Straturi, Subsol, Sursa } from './ecrane';
import { dist, toLL, toM, type P, type Path } from './graf';
import { Urmarire, durata, indicatii, metri, punct, type Stare } from './ghid';
import { Harta, type Ace } from './harta';
import { Ac, Caret, Ico, Inainte, Mini } from './icoane';
import { Busola, Gps, Simulare, Treaz, type Citire, type EroareGps } from './loc';
import { Banda, Nume, type Foaie, type MinSv } from './locurile';
import { indicatiiAuto, secRamase } from './masina';
import { mem } from './mem';
import { Directia, JosMers, despre, type Mersul } from './mersul';
import { Apare, Ecranul, Mesaj, SARE, coboara, faraMiscare, sens, urca } from './misca';
import { ICO, bucatiDin, culLinie, cuModuri, minAuto, minPlan, type Fel, type Plan } from './mod';
import { Panou, type Niv, type Trepte } from './panou';
import { CU, Traseul, alesDin, felDin, pornire, type Cu } from './planul';
import { recente, regaseste, tineMinte, uitaRecente } from './recente';
import { Rigla, type Masura } from './rigla';
import { NUME, citeste, nou, ordine, poz as pozSv, scrie, type FelSalvat, type Salvat } from './salvate';
import type { Stil } from './stiluri';
import type { Ales, Calatorie, EtLinie } from './transport';
import { Capete, Drumul } from './traseu';

type Ecran = ({ e: 'start' } | { e: 'alege' } | { e: 'acasa' } | { e: 'lista'; sub: string } | { e: 'loc'; x: Loc } | { e: 'pin'; fel: FelSalvat; id?: string; /** alegi un capăt al drumului, nu un loc de salvat */ capat?: Capat; p: P; a: string } | { e: 'drum'; /** null = de unde ești */ de: Loc | null; la: Loc | null; cu: Cu; i: number } | { e: 'mers'; x: Loc; sim: boolean } | { e: 'ajuns'; x: Loc; m: number; min: number; sim: boolean; fel: Fel; rest: number; plec: P; p: P; vazute: Loc[]; ales: Ales })
  & { /** al câtelea ecran deschis; unde ai rămas în el, ca să-l regăsești la fel când te întorci */ k?: number; scr?: number; niv?: Niv };
interface Poz { p: P; acc: number; sursa: 'gps' | 'manual'; strada: string }
const CUL: Record<string, string> = { re: 'var(--rosu)', ma: 'var(--ambra)', tr: 'var(--alb)', fa: 'var(--verde)', vz: 'var(--pruna)', al: 'var(--gri)' }, OP: Record<string, string> = { tr: 'var(--op)', re: '#D93A14', ma: '#F9B21D', vz: '#96305F' };
const iphone = /iPhone|iPad/.test(navigator.userAgent);
const MSG: Record<EroareGps, string> = {
  refuzat: iphone ? 'Nu am voie să văd unde ești. Îmi dai voie din Configurări, Aplicații, Safari, Localizare. Până atunci alege un punct pe hartă.' : 'Nu am voie să văd unde ești. Îmi dai voie din setările browserului. Până atunci alege un punct pe hartă.',
  indisponibil: 'Nu prind semnal GPS aici. Încearcă afară, sub cerul liber, sau alege un punct pe hartă.',
  lipsa: 'Browserul acesta nu îmi arată unde ești. Alege un punct pe hartă.',
};
/** până unde coboară bara cu cele două capete */
const CAP = 116;
type EcDrum = Extract<Ecran, { e: 'drum' }>;
let nr = 0;

export function App({ baza, harta }: { baza: Baza; harta: Harta }) {
  const [st, setSt] = useState<Ecran[]>([{ e: 'start', k: 0 }]);
  const ec = st[st.length - 1];
  const [raza, setRaza] = useState(10), [cat, setCat] = useState<string | null>(null), [tab, setTab] = useState('');
  const [poz, setPoz] = useState<Poz | null>(null), [ver, setVer] = useState(0);
  const [cauta, setCauta] = useState(false), [scris, setScris] = useState(''), [rec, setRec] = useState(recente), [mesaj, setMesaj] = useState<{ t: string; bun: boolean; k: number } | null>(null), [mutat, setMutat] = useState(false), [astept, setAstept] = useState(false), [niv, setNiv] = useState<Niv>(1);
  const [plat, setPlat] = useState(harta.plat), [stil, setStil] = useState<Stil>(harta.stil), [straturi, setStraturi] = useState(false);
  const [dim, setDim] = useState(() => { const a = document.getElementById('app')!; return { w: a.clientWidth, h: a.clientHeight }; });
  const [nav, setNav] = useState<Stare | null>(null), [acc, setAcc] = useState(0), [urmaresc, setUrmaresc] = useState(true);
  /** ce scrie sub ac cât alegi un punct; ridicat = degetul mută harta */
  const [sub, setSub] = useState(''), [ridicat, setRidicat] = useState(false);
  const gps = useRef(new Gps()), sim = useRef(new Simulare()), treaz = useRef(new Treaz()), inp = useRef<HTMLInputElement>(null);
  const mers = useRef<Mersul | null>(null);
  // cu ce mergi; alegerea ține cât stai pe același loc
  const [gata, setGata] = useState<'' | 'da' | 'nu'>(cuModuri ? '' : 'nu'), [alg, setAlg] = useState<{ id: string; fel: Fel | null; ales: Ales; i: number }>({ id: '', fel: null, ales: '', i: 0 });
  // locurile salvate
  const [salvate, setSalvate] = useState<Salvat[]>(citeste), [minSv, setMinSv] = useState<MinSv>({}), [adaug, setAdaug] = useState<{ fel: FelSalvat; id?: string } | null>(null), [capat, setCapat] = useState<Capat | null>(null), [foaie, setFoaie] = useState<(Foaie & { p: P }) | null>(null);
  const dupaGps = useRef<(() => void) | null>(null);
  // busola
  const busola = useRef(new Busola()), [bus, setBus] = useState(false), rotDe = useRef(Infinity), acRef = useRef<HTMLButtonElement>(null), spusSlab = useRef(false);
  const R = useRef({ poz, ec, urmaresc, niv, astept }); R.current = { poz, ec, urmaresc, niv, astept };

  useEffect(() => { const a = document.getElementById('app')!, o = new ResizeObserver(() => setDim({ w: a.clientWidth, h: a.clientHeight })); o.observe(a); return () => o.disconnect(); }, []);
  const spune = (t: string, bun = false) => setMesaj({ t, bun, k: ++nr }), tace = () => setMesaj(null);
  useEffect(() => { if (!mesaj) return; const t = setTimeout(tace, 2100 + mesaj.t.length * 46); return () => clearTimeout(t); }, [mesaj]);

  // ---------------------------------------------------------------- înainte și înapoi, inclusiv cu gestul telefonului
  // Fiecare ecran e un pas în istoric. Căutarea și foile sunt și ele câte un pas, ca „înapoi” să le închidă întâi pe ele.
  const stRef = useRef(st); stRef.current = st;
  const peste = useRef(false), ignora = useRef(0);
  const scoate = () => { peste.current = false; setCauta(false); setScris(''); setStraturi(false); setFoaie(null); setAdaug(null); setCapat(null); inp.current?.blur(); };
  const deschidePeste = (f: () => void) => { if (peste.current) scoate(); else if (!DEMO) history.pushState({ n: stRef.current.length }, ''); peste.current = true; f(); };
  const sari = (d: number) => { if (DEMO || !d) return; ignora.current++; setTimeout(() => { ignora.current = 0; }, 700); history.go(-d); };
  const inchidePeste = () => { if (!peste.current) return; scoate(); sari(1); };
  const pune = (s: Ecran[], v: -1 | 0 | 1) => { sens.v = v; stRef.current = s; setSt(s); setNiv(s[s.length - 1].niv ?? 1); setMutat(false); setSub(''); tace(); };
  const mergi = useCallback((e: Ecran, inloc = false) => {
    const s = stRef.current, vechi = s[s.length - 1], strat = peste.current; if (strat) scoate(); e.k = ++nr;
    if (!inloc) { vechi.scr = document.querySelector('.ecran:not(.pleaca) .scr')?.scrollTop ?? 0; vechi.niv = R.current.niv; }
    const t = inloc ? [...s.slice(0, -1), e] : [...s, e]; pune(t, inloc ? 0 : 1); if (DEMO) return;
    if (inloc) { history.replaceState({ n: t.length }, ''); if (strat) sari(1); } else strat ? history.replaceState({ n: t.length }, '') : history.pushState({ n: t.length }, '');
  }, []);
  /** schimbă ce ai ales în „De unde, până unde”, fără ecran nou */
  const schimba = (p: Partial<EcDrum>) => { const s = stRef.current, v = s[s.length - 1]; if (v.e !== 'drum') return; const t = [...s.slice(0, -1), { ...v, i: 0, ...p }]; stRef.current = t; setSt(t); setMutat(false); };
  const lui = (n: number) => { if (R.current.ec.e === 'mers') opreste(true); if (n > 0 && n < stRef.current.length) pune(stRef.current.slice(0, n), -1); };
  const inapoi = useCallback(() => (DEMO ? lui(stRef.current.length - 1) : history.back()), []);
  const acasa = useCallback(() => { const s = stRef.current, d = s.length - 1 + +peste.current; if (peste.current) scoate(); const a = s.find(x => x.e === 'acasa'); pune([{ e: 'acasa', k: ++nr, scr: a?.scr }], s[0].e === 'start' ? 1 : -1); if (!DEMO) { if (d) sari(d); history.replaceState({ n: 1 }, ''); } }, []);
  useEffect(() => {
    if (DEMO) return; const f = (ev: PopStateEvent) => { if (ignora.current) { ignora.current--; return; } if ((ev as any).hasUAVisualTransition) faraMiscare(); if (peste.current) return scoate(); lui(Math.max(1, ev.state?.n ?? 1)); };
    history.replaceState({ n: 1 }, ''); addEventListener('popstate', f); return () => removeEventListener('popstate', f);
  }, []);

  // ---------------------------------------------------------------- unde ești
  const aseaza = useCallback((p: P, a: number, sursa: 'gps' | 'manual') => {
    if (!baza.porneste(p)) return false;
    const strada = baza.strada(p); setPoz({ p, acc: a, sursa, strada }); harta.tuEsti(p, strada); harta.contururi(baza.contururi()); setVer(v => v + 1); if (sursa === 'gps') mem.set('ultim', p.map(Math.round).join()); return true;
  }, []);
  const laInceput = () => { if (R.current.ec.e !== 'start' && R.current.ec.e !== 'alege') mergi({ e: 'start' }, true); };
  const citire = useCallback((c: Citire) => {
    const p = toM(c.lon, c.lat), { poz, ec, astept } = R.current;
    if (ec.e === 'mers' && !ec.sim) return pasMers(p, c.acc);
    if (!baza.inZona([c.lon, c.lat])) {
      setAstept(false); gps.current.stop(); dupaGps.current = null; if (poz) setPoz({ ...poz, sursa: 'manual' }); else laInceput();
      return spune('Ești în afara Bucureștiului. Deocamdată știu doar orașul și marginile lui, dar poți alege un punct pe hartă și te plimbi prin el.');
    }
    if (ec.e === 'mers' || ec.e === 'ajuns') return; // cât vezi drumul de probă, pionul e al simulării
    setAstept(false);
    if (!poz || poz.sursa !== 'gps' || dist(poz.p, p) > 25 || c.acc < poz.acc * .5) { if (!aseaza(p, c.acc, 'gps')) return spune('Nu găsesc nicio stradă lângă tine.'); if (R.current.ec.e === 'start') acasa(); if (!poz || astept) harta.sari(); }
    const f = dupaGps.current; dupaGps.current = null; if (f) setTimeout(f, 0);
  }, []);
  const eroare = useCallback((e: EroareGps) => { setAstept(false); dupaGps.current = null; if (R.current.ec.e === 'mers') { if (!(R.current.ec as { sim: boolean }).sim) spune('Am pierdut semnalul GPS o clipă. Îl caut.'); return; } const { poz } = R.current; if (!poz) laInceput(); else if (e !== 'indisponibil' || poz.acc >= 500) setPoz({ ...poz, sursa: 'manual' }); spune(MSG[e]); }, []);
  const cuGps = useCallback(() => { mem.set('mod', 'gps'); setAstept(true); gps.current.start(citire, eroare); }, []);
  const manual = useCallback((p: P) => { if (!aseaza(p, 0, 'manual')) return spune('Aici nu e nicio stradă. Mută puțin harta.'); gps.current.stop(); mem.set('mod', 'manual'); mem.set('punct', p.join()); acasa(); harta.sari(); }, []);
  useEffect(() => {
    const cit = (k: string) => { const q = mem.get(k)?.split(',').map(Number); return q?.length === 2 && q.every(isFinite) ? q as P : null; }, m = DEMO ? '' : mem.get('mod'), q = cit(m === 'gps' ? 'ultim' : 'punct');
    // la redeschidere pornim din ultimul loc știut și ne mutăm singuri când vine GPS-ul, ca să nu aștepți
    if (m === 'gps') { if (q && aseaza(q, 500, 'gps')) acasa(); cuGps(); } else if (m === 'manual' && q && aseaza(q, 0, 'manual')) acasa();
    harta.onMuta = () => { setMutat(true); setUrmaresc(false); rotDe.current = Infinity; };
    harta.onTrage = da => { const e = R.current.ec.e; if (e !== 'alege' && e !== 'pin') return; setRidicat(da); if (!da) { const p = toM(...harta.centru()), ec = R.current.ec; setSub(ec.e === 'pin' && ec.a && dist(p, ec.p) < 35 ? ec.a : adresaLa(p)); } };
    harta.map.on('rotate', () => acRef.current?.style.setProperty('--ac', -harta.rotatie + 'deg'));
    harta.puneSalvate(salvate); if (cuModuri) harta.gata.then(() => Promise.all([baza.moduri(), baza.detalii().catch(() => {})])).then(() => setGata('da'), () => setGata('nu')).then(() => { baza.pregateste(); baza.semne; });
    return () => { gps.current.stop(); sim.current.stop(); };
  }, []);

  // ---------------------------------------------------------------- navigarea
  const planuri = (x: Loc, ales: Ales = ''): Plan => {
    const p = poz!.p, jos = baza.traseu(x), auto = baza.auto?.traseu(p, x.pts) ?? null, f = baza.field, tr = baza.tr && f ? baza.tr.cauta(baza, f, x, new Date(), ales) : [];
    return { jos, auto, tr: jos ? tr.filter(c => c.mers < jos.len * .9) : tr };
  };
  const plan = useMemo(() => (ec.e === 'loc' && poz ? planuri(ec.x, alg.id === ec.x.id ? alg.ales : '') : null), [ec, ver, gata, alg.id, alg.ales]);
  /** până la jumătate de oră, pe jos; mai departe, cum ai ales ultima dată sau cu transportul în comun */
  const implicit = (p: Plan): Fel => {
    const j = p.jos ? p.jos.len / 80 : Infinity; if (j <= 30) return 'jos'; const m = mem.get('departe');
    if (m === 'auto' && p.auto) return 'auto'; if (m === 'jos' && p.jos) return 'jos'; return p.tr.length && p.tr[0].min < j * .8 ? 'tr' : j > 45 && p.auto ? 'auto' : 'jos';
  };
  // „De unde, până unde”
  const dr = ec.e === 'drum' ? ec : null, plecDe = dr?.de ? pornire(dr.de, dr.la) : null, aici = !plecDe || (poz?.sursa === 'gps' && dist(plecDe, poz.p) < 60);
  const T = useMemo(() => (dr?.la && poz ? new Traseul(baza, plecDe ?? poz.p, dr.la) : null), [dr?.de, dr?.la, dr?.de ? 0 : ver, gata]), planT = useMemo(() => (T && dr ? T.plan(dr.cu) : null), [T, dr?.cu]);
  const F = ec.e === 'loc' && alg.id === ec.x.id ? alg : { id: ec.e === 'loc' ? ec.x.id : '', fel: null, ales: '' as Ales, i: 0 }, fel: Fel = dr ? felDin(dr.cu) : F.fel ?? (plan ? implicit(plan) : 'jos'), pl = planT ?? plan, varianta = dr ? dr.i : F.i, cal = pl?.tr[varianta] ?? null;
  const ruta = !pl ? null : fel === 'jos' ? pl.jos : fel === 'auto' ? pl.auto : null, minDrum = pl && !T?.aici ? minPlan(pl, fel, varianta) : null;
  const alegeFel = (f: Fel) => { if (plan?.jos && plan.jos.len > 2400) mem.set('departe', f); setMutat(false); setAlg({ ...F, fel: f }); };

  const alesAcum = (): Ales => (dr ? alesDin(dr.cu) : ec.e === 'ajuns' ? ec.ales : F.ales);
  function porneste(x: Loc, simulat: boolean, f: Fel, p: Plan, c: Calatorie | null, inloc = false, din?: P) {
    const path = f === 'auto' ? p.auto : f === 'jos' ? p.jos : c?.et[0].path; if (!path) return spune('Nu găsesc un drum până acolo.');
    const m: Mersul = { u: null!, path, x, total: path.len, t0: Date.now(), sim: simulat, vis: 0, bear: 0, raw: path.pts[0], off: 0, fel: f, i: 0, faza: '', urcat: 0, de: null, plec: din ?? poz!.p, vazute: [], ales: alesAcum(), ...(f === 'auto' ? { auto: p.auto! } : {}), ...(f === 'tr' ? { cal: c!, total: c!.et.reduce((s, e) => s + e.path.len, 0) } : {}) };
    mers.current = m; if (f === 'jos' && mem.get('busola') === '1' && !busola.current.pornita) pornesteBusola(true);
    f === 'tr' ? etapa(0) : drum(path); m.bear = m.u.curs();
    setUrmaresc(true); setAcc(0); mergi({ e: 'mers', x, sim: simulat }, inloc); treaz.current.start(); R.current.ec = { e: 'mers', x, sim: simulat };
  }
  /** începe să urmărească un traseu: tot drumul sau, la transport, o bucată din el */
  function drum(path: Path, dest?: string) {
    const m = mers.current!, a = m.fel === 'auto', et = m.cal?.et[m.i]; m.path = path; m.vis = 0; harta.zn = a ? 16.5 : et?.fel === 'linie' ? 15.8 : 17.4;
    const text = dest ?? `Ai ajuns la ${m.x.n}`, pasi = a ? indicatiiAuto(m.auto!, baza.strazi, text) : et?.fel === 'linie' ? [{ at: path.len, len: 0, dir: 'sosire' as const, street: '', text }] : indicatii(path, baza.strazi, text);
    if (et?.fel !== 'linie') baza.semne.pune(path, pasi, m.x.id, a); m.u = new Urmarire(path, pasi, a || et?.fel === 'linie'); setNav(m.u.update(path.pts[0], 5));
    if (m.sim && m.faza !== 'astept') {
      const e = et?.fel === 'linie' ? et : null, d = m.auto, interp = (x: number[], y: number[], v: number) => { let i = 1; while (i < x.length - 1 && x[i] < v) i++; const l = x[i] - x[i - 1]; return y[i - 1] + (y[i] - y[i - 1]) * (l > 0 ? Math.max(0, (v - x[i - 1]) / l) : 1); };
      sim.current.start(path, c => pasMers(toM(c.lon, c.lat), c.acc), e ? min => interp(e.tm, e.at, min) : d ? min => (min * 60 >= d.sec[d.sec.length - 1] ? path.len + 50 * (min * 60 - d.sec[d.sec.length - 1]) : interp(d.sec, d.cum, min * 60)) : undefined);
    }
  }
  /** ține minte clădirile cunoscute pe lângă care ai trecut până aici */
  function strange() {
    const m = mers.current!, e = m.cal?.et[m.i]; if (!m.u || (e?.fel === 'linie' && (e.l.f === 'm' || m.faza !== 'in'))) return;
    for (const { at, x } of baza.semne.peDrum(m.path, m.x.id)) if (at <= m.u.along + 15 && !m.vazute.includes(x)) m.vazute.push(x);
  }
  function etapa(i: number) {
    const m = mers.current!, c = m.cal!; strange(); sim.current.stop(); if (i >= c.et.length) return sosit();
    const e = c.et[i]; m.i = i; m.faza = e.fel === 'linie' ? 'astept' : ''; m.de = null; drum(e.path, e.fel === 'mers' && i < c.et.length - 1 ? `Ai ajuns la stația ${e.spre}` : undefined);
    if (m.sim && e.fel === 'linie') setTimeout(() => { if (mers.current === m && m.i === i && m.faza === 'astept') urcat(); }, 3200);
  }
  function urcat() { const m = mers.current; if (!m?.cal) return; m.faza = 'in'; m.urcat = Date.now(); drum(m.path); }
  function sosit() {
    const m = mers.current!; if (!m.cal) strange();
    const vazute = [...m.vazute].sort((a, b) => (b.mare ?? 0) - (a.mare ?? 0)).slice(0, 4), e: Ecran = { e: 'ajuns', vazute: m.vazute.filter(x => vazute.includes(x)), x: m.x, m: m.total, min: Math.max(1, m.sim ? (m.auto ? minAuto(m.auto) : m.cal ? m.cal.min : m.total / 80) : (Date.now() - m.t0) / 60000), sim: m.sim, fel: m.fel, rest: m.auto?.rest ?? 0, plec: m.plec, p: m.raw, ales: m.ales }; opreste();
    if (!m.sim) aseaza(m.raw, 15, 'gps'); mergi(e, true); harta.sari();
  }
  function pasMers(p: P, a: number) {
    const m = mers.current; if (!m) return; const e = m.cal?.et[m.i]; setAcc(a);
    if (e?.fel === 'linie' && !m.sim) {
      if (m.faza === 'astept') { m.raw = p; m.de ??= p; const s = m.u.update(p, a); m.off = 0; if (a < 60 && s.along > 130 && s.off < 60 && dist(p, m.de) > 110) urcat(); else { m.u.along = 0; setNav({ ...s, along: 0, ramas: m.path.len }); } return; }
      // în metrou nu e semnal: poziția vine din orar, până când GPS-ul te găsește afară, la stația la care cobori
      if (e.l.f === 'm') { if (a < 50 && dist(p, e.path.pts[e.path.pts.length - 1]) < 220 && Date.now() - m.urcat > 60000) { m.raw = p; etapa(m.i + 1); } return; }
    }
    const s = m.u.update(p, a); m.raw = p; m.off = s.off;
    if (e?.fel === 'linie') { if (s.ramas < (m.sim ? 6 : 40)) return etapa(m.i + 1); setNav(s); return; }
    if (s.ajuns) return m.cal ? etapa(m.i + 1) : sosit();
    const ocol = (d: Path) => { strange(); m.total = Math.max(1, m.total - m.path.len + s.along + d.len); }; // totalul ține minte și ce ai mers până aici
    if (s.pierdut && !m.sim) {
      const alta = 'Nicio problemă, am găsit alt drum de aici.';
      if (m.fel === 'auto') { const d = baza.auto!.traseu(p, m.x.pts, directia(p, m)); if (d) { m.auto = d; ocol(d); drum(d); setNav(m.u.update(p, a)); spune(alta); return; } }
      else if (m.cal) { const f = baza.graf.field(p, 5000), end = m.path.pts[m.path.pts.length - 1], z = baza.graf.snap(end, 160), d = f && z && baza.graf.path(f, z, end); if (d) { ocol(d); drum(d, e && m.i < m.cal.et.length - 1 ? `Ai ajuns la stația ${(e as { spre: string }).spre}` : undefined); setNav(m.u.update(p, a)); spune(alta); return; } }
      else if (aseaza(p, a, 'gps')) { const d = baza.traseu(m.x); if (d) { ocol(d); drum(d); setNav(m.u.update(p, a)); spune(alta); return; } }
    }
    m.de = !m.de || dist(m.de, p) > 25 ? p : m.de; setNav(s);
  }
  /** încotro mergi cu mașina, din ultimele două poziții */
  const directia = (p: P, m: Mersul) => (m.de && dist(m.de, p) > 8 ? (Math.atan2(p[0] - m.de[0], p[1] - m.de[1]) * 180) / Math.PI : undefined);
  /** `ramai`: te-ai oprit pe drum, deci de aici pornim data viitoare */
  function opreste(ramai = false) { const m = mers.current; mers.current = null; sim.current.stop(); treaz.current.stop(); if (ramai && m && !m.sim && R.current.poz && dist(R.current.poz.p, m.raw) > 12) aseaza(m.raw, 15, 'gps'); }
  /** minute până la capăt, cu tot ce mai urmează */
  function minRamase(s: Stare): number {
    const m = mers.current!; if (m.auto) return secRamase(m.auto, s.along) / 60; if (!m.cal) return s.ramas / 80;
    const e = m.cal.et[m.i], apoi = m.cal.et.slice(m.i + 1).reduce((t, x) => t + x.min + (x.fel === 'linie' ? x.asteapta : 0), 0);
    return apoi + (e.fel === 'mers' ? s.ramas / 80 : m.faza === 'astept' ? e.asteapta + e.min : e.min * (s.ramas / Math.max(1, e.path.len)));
  }
  useEffect(() => {
    if (ec.e !== 'mers') return; let id = 0, last = performance.now(), draw = 0, sec = 0, prima = true, loc = '', miscat = last;
    const f = (t: number) => {
      id = requestAnimationFrame(f); const m = mers.current, dt = t - last; if (!m || dt < 24) return; last = t; const e = m.cal?.et[m.i], linie = e?.fel === 'linie' ? e : null;
      if (linie?.l.f === 'm' && m.faza === 'in' && !m.sim && t - sec > 1000) { // sub pământ: după minutele din orar
        sec = t; const min = (Date.now() - m.urcat) / 60000; let i = 1; while (i < linie.tm.length - 1 && linie.tm[i] < min) i++; const l = linie.tm[i] - linie.tm[i - 1], a = Math.min(m.path.len - 2, linie.at[i - 1] + (linie.at[i] - linie.at[i - 1]) * Math.max(0, Math.min(1, l ? (min - linie.tm[i - 1]) / l : 1)));
        m.u.along = a; m.off = 0; setNav(n => n && { ...n, along: a, ramas: m.path.len - a });
      }
      m.vis += (m.u.along - m.vis) * (1 - Math.exp(-dt / (m.auto ? 700 : 480))); if (Math.abs(m.u.along - m.vis) > (m.auto || linie ? 400 : 90)) m.vis = m.u.along;
      const g = busola.current.grade, cb = g !== null && !m.auto && m.faza !== 'in', c = cb ? g : m.u.curs(); let d = ((c - m.bear + 540) % 360) - 180; if (cb && Math.abs(d) < .8) d = 0; m.bear += d * (1 - Math.exp(-dt / (cb ? 160 : 700)));
      const q = m.off > (m.auto ? 32 : 22) ? m.raw : punct(m.path, m.vis), priv = cb ? q : punct(m.path, Math.min(m.path.len, m.vis + (m.auto ? 45 : linie ? 30 : 12))), incl = linie ? 45 : 60; const aici = `${Math.round(q[0] * 10)} ${Math.round(q[1] * 10)} ${Math.round(m.bear * 4)} ${R.current.urmaresc} ${m.i} ${m.faza} ${harta.atins} ${harta.plat}`;
      if (aici !== loc) { loc = aici; miscat = t; } if (t - miscat > 2500) return; // stai pe loc (semafor, stație): harta nu se mai redesenează degeaba, ține bateria
      harta.tuEsti(q);
      if (prima) { prima = false; harta.coboara(priv, m.bear, incl); }
      if (R.current.urmaresc) harta.urmareste(priv, m.bear, dt, incl);
      if (t - draw > 220) { draw = t; harta.puneRuta(m.path, m.vis, m.cal ? { ...(linie ? { c: culLinie(linie.l) } : {}), alte: bucatiDin(m.cal, m.i + 1) } : {}); }
    };
    id = requestAnimationFrame(f); return () => cancelAnimationFrame(id);
  }, [ec.k]);

  // ---------------------------------------------------------------- busola
  async function pornesteBusola(tacut = false) {
    const er = await busola.current.start((g, slab) => {
      harta.busola(g); const { poz, ec } = R.current;
      if (ec.e === 'acasa' && poz && performance.now() > rotDe.current) harta.dupaTelefon(poz.p, g);
      if (slab && !spusSlab.current) { spusSlab.current = true; spune('Busola nu e sigură aici. Mișcă telefonul în formă de 8 ca să se regleze.'); }
    });
    if (er) { if (!tacut) spune(er === 'refuzat' ? 'Nu am voie să folosesc busola. Închide de tot aplicația, deschide-o din nou și apasă „Permite” când te întreabă.' : 'Telefonul acesta nu îmi dă date de la busolă.'); if (er === 'refuzat') mem.set('busola', '0'); return; }
    mem.set('busola', '1'); setBus(true); setUrmaresc(true); if (!tacut) spune('Harta se întoarce acum după tine.', true); if (R.current.ec.e === 'acasa') { setMutat(false); rotDe.current = performance.now() + 500; }
  }
  const comutaBusola = () => {
    if (!bus) return void pornesteBusola();
    busola.current.stop(); harta.busola(null); setBus(false); mem.set('busola', '0'); rotDe.current = Infinity; if (ec.e !== 'mers') harta.map.easeTo({ bearing: 0, duration: 500 });
  };

  // ---------------------------------------------------------------- locuri salvate
  const locDin = (s: Salvat): Loc => baza.punct('f' + s.id, pozSv(s), s.n, s.a || 'Loc salvat');
  const undeE = (x: Loc): P => (x.loc && !x.pts.length ? x.loc : x.pts[0]);
  const salvatul = (x: Loc) => salvate.find(s => x.id === 'f' + s.id || (s.o === x.n && dist(pozSv(s), undeE(x)) < 2)) ?? null;
  const pastreaza = (a: Salvat[], text: string) => { const ok = scrie(a); setSalvate(a); harta.puneSalvate(a); ok ? spune(text, true) : spune('Telefonul nu mă lasă să țin minte locul. Dacă ești în navigare privată, deschide pagina normal.'); };
  const deschide = (s: Salvat) => mergi({ e: 'loc', x: locDin(s) }, R.current.ec.e === 'loc');
  const planuriRef = useRef(planuri); planuriRef.current = planuri;
  const pleacaRef = useRef(porneste); pleacaRef.current = porneste;
  const pleaca = (s: Salvat) => {
    const x = locDin(s), da = () => { const p = planuriRef.current(x), f = implicit(p); mergi({ e: 'loc', x }); pleacaRef.current(x, R.current.poz!.sursa !== 'gps', f, p, p.tr[0] ?? null); };
    if ((poz!.sursa === 'gps' && !astept) || DEMO) da(); else { dupaGps.current = da; cuGps(); }
  };
  const salvate2 = useRef({ deschide, salvate }); salvate2.current = { deschide, salvate };
  const cautaAcum = () => { if (cauta || peste.current) return; if (ec.e !== 'acasa') return inp.current?.blur(); setRec(recente()); deschidePeste(() => setCauta(true)); };
  // cele două capete ale drumului
  const traseu = (la: Loc | null = null, cu = mem.get('cu') as Cu) => mergi({ e: 'drum', de: null, la, cu: CU.includes(cu) ? cu : '', i: 0 });
  const cautaCapat = (c: Capat) => { setRec(recente()); deschidePeste(() => { setCapat(c); setCauta(true); }); inp.current?.focus(); };
  const locAici = (): Loc => baza.punct('aici', poz!.p, poz!.sursa === 'gps' ? 'Locul în care sunt' : poz!.strada || 'Punctul de pe hartă', adresaLa(poz!.p) || 'Pe hartă');
  const puneCapat = (x: Loc | null) => { const c = capat!; inchidePeste(); if (x && x.id !== 'aici') tineMinte(x); schimba(c === 'de' ? { de: x } : { la: x ?? locAici() }); if (!x && poz!.sursa !== 'gps' && !DEMO) cuGps(); };
  const inverseaza = () => { if (!dr?.la) return; const de = dr.la.id === 'aici' ? null : dr.la; schimba({ de, la: dr.de ?? locAici() }); };
  const numeDe = !dr ? '' : dr.de ? dr.de.n : poz?.sursa === 'gps' ? 'Locul în care sunt' : poz?.strada || 'Punctul de pe hartă';
  const adauga = (fel: FelSalvat) => { cautaAcum(); setAdaug({ fel }); inp.current?.focus(); };
  /** după ce ai ales locul: întâi potrivești acul pe clădire */
  const potriveste = (p: P, a = '') => mergi({ e: 'pin', fel: adaug?.fel ?? 'alt', p, a });
  const adresaLa = (p: P) => { const s = baza.strada(p); return s ? 'Lângă ' + s : ''; };
  const pinGata = () => {
    if (ec.e !== 'pin') return; const c = harta.centru(); if (!baza.inZona(c)) return spune('Punctul e în afara orașului pe care îl știu.'); const p = toM(...c), a = ec.a && dist(p, ec.p) < 35 ? ec.a : adresaLa(p);
    if (ec.capat) { const s = stRef.current.slice(0, -1), d = s[s.length - 1], x = baza.punct('p' + p.map(Math.round).join('.'), p, a.replace(/^Lângă /, '') || 'Punct pe hartă', a || 'Pe hartă'); if (d.e === 'drum') { pune([...s.slice(0, -1), { ...d, [ec.capat]: x, i: 0 }], -1); if (!DEMO) sari(1); } return; }
    if (ec.id) { const v = salvate.map(s => (s.id === ec.id ? { ...s, ll: c.map(q => Math.round(q * 1e6) / 1e6) as P, a, o: undefined } : s)); acasa(); pastreaza(v, 'L-am mutat aici.'); }
    else if (ec.fel === 'alt') deschidePeste(() => setFoaie({ fel: 'alt', n: '', a, p })); else { acasa(); pastreaza(nou(salvate, ec.fel, '', p, a), `Am ținut minte „${NUME[ec.fel]}”.`); }
  };
  const foaieGata = (fel: FelSalvat, n: string) => {
    const f = foaie!, nm = fel === 'alt' ? n.trim() : NUME[fel], v = f.id ? ordine(salvate.filter(s => s.id === f.id || fel === 'alt' || s.fel !== fel).map(s => (s.id === f.id ? { ...s, fel, n: nm } : s))) : nou(salvate, fel, n, f.p, f.a, f.o);
    // rămâi unde ești: dacă erai la un loc, vezi locul, nu te arunc pe prima pagină
    if (ec.e === 'loc') { const s = f.id && ec.x.id === 'f' + f.id ? v.find(s => s.id === f.id) : null; if (s) mergi({ e: 'loc', x: locDin(s) }, true); else inchidePeste(); } else acasa();
    pastreaza(v, f.id ? 'Gata, am schimbat.' : `Am ținut minte „${nm}”.`);
  };
  const deschideFoaia = (x: Loc) => { const s = salvatul(x); deschidePeste(() => setFoaie(s ? { id: s.id, fel: s.fel, n: s.n, a: s.a, p: pozSv(s) } : { fel: 'alt', n: x.fel === 'strada' ? '' : x.n.slice(0, 24), a: x.id[0] === 'p' || x.id[0] === 'i' ? x.text ?? '' : x.fel === 'strada' ? x.n : x.a ? `${x.n}, ${x.a}` : x.n, p: undeE(x), o: x.n })); };
  // minutele de pe carduri se calculează pe rând, ca pagina să rămână iute; cele vechi rămân până vin cele noi
  useEffect(() => {
    if (ec.e !== 'acasa' || !poz || (cuModuri && !gata)) return; let viu = true;
    (async () => { await new Promise(r => setTimeout(r, 420)); for (const s of salvate) { await new Promise(r => setTimeout(r, 30)); if (!viu) return; const p = planuriRef.current(locDin(s)), f = implicit(p), m = minPlan(p, f); setMinSv(o => ({ ...o, [s.id]: m === null ? null : { f, min: m } })); } })();
    return () => { viu = false; };
  }, [salvate, ver, gata, ec.e]);

  // ---------------------------------------------------------------- liste și numere
  const deschis = cat && CATS.find(c => c.id === cat) || null;
  const toate = useMemo(() => { const o: Record<string, Loc[]> = {}; for (const c of CATS) for (const s of c.subs) o[s.id] = poz ? baza.imprejur(s.id) : []; return o; }, [ver]);
  const cate = (id: string) => { const a = toate[id]; let n = 0; while (n < a.length && minute(a[n].d) <= raza) n++; return n; };
  const lista = useMemo(() => (ec.e === 'lista' && poz ? baza.lista(ec.sub, tab) : []), [ec, tab, ver]);
  const inRaza = useMemo(() => lista.filter(x => minute(x.d) <= raza), [lista, raza]);
  const hist = useMemo(() => (ec.e === 'lista' ? lista.map(x => x.d / 80) : null), [lista]);

  // ---------------------------------------------------------------- panoul și harta
  const { w, h } = dim, cs = getComputedStyle(document.documentElement), safe = parseFloat(cs.getPropertyValue('--sus')) || 0, sb = parseFloat(cs.getPropertyValue('--jos')) || 0;
  // cât de înalt e panoul: strâns, la mijloc, întins. Deasupra lui încap mereu bara de sus și butoanele hărții
  const trepte = useMemo((): Trepte | null => { const T2 = h - 106 - safe, loc = (v: number) => Math.round(Math.min(v, h - safe - 62 - (h < 660 ? 178 : 204))); return ec.e === 'acasa' ? [98 + sb, loc(h * (deschis ? .62 : .5)), T2]
    : ec.e === 'lista' ? [104 + sb, loc(h * .54), T2] : ec.e === 'loc' ? [208 + sb, Math.round(Math.max(h * .52, cuModuri ? Math.min(428 + sb * .5, h - safe - 176) : 392)), T2]
    : ec.e === 'drum' ? [(ec.la ? 232 : 150) + sb, Math.round(Math.max(Math.min(h * .57, h - safe - CAP - 204), 322 + sb)), h - safe - CAP - 12] : null; }, [ec.e, h, !!deschis, safe, sb, !!dr?.la]);
  const cuInapoi = ec.e === 'ajuns' && !ec.sim && dist(ec.p, ec.plec) >= 60;
  const hp = trepte ? trepte[niv] : sb + (ec.e === 'start' ? 306 : ec.e === 'alege' || ec.e === 'pin' ? 182 : ec.e === 'mers' ? 72 : ec.e === 'ajuns' ? (cuInapoi ? 418 : 366) + (ec.vazute.length && h > 700 ? 160 : 0) : 0), sus = !!trepte && niv === 2;
  const tp = ec.e === 'drum' ? CAP + 6 + safe : ec.e === 'mers' ? 84 + safe : ec.e === 'acasa' ? 100 + safe : 54 + safe;
  /** reperul de la cotitura următoare; clădirile 3D și metroul se văd deja pe hartă */
  const semn = ec.e === 'mers' && nav && nav.panaLa < 260 && nav.pas.semn && !nav.pas.semn.x.poza && nav.pas.semn.x.mod !== 'm' ? nav.pas.semn : null;
  const vazut = useRef('');
  useEffect(() => {
    if (sus) return; harta.padding(tp, hp, ec.e === 'lista' || ec.e === 'loc' || ec.e === 'drum' ? 50 : 0); const v = vazut.current; vazut.current = ec.e;
    if (ec.e === 'start') { harta.puneAce([]); harta.puneRuta(null); harta.liniiMetrou(null); if (!v) harta.map.jumpTo({ center: toLL([-60, 60]), zoom: 14.3, pitch: harta.plat ? 0 : 50, bearing: -18, padding: { top: 0, bottom: hp, left: 0, right: 0 } }); else harta.aproapeDe([-60, 60], 14.3, 50); return; }
    if (ec.e === 'alege') { harta.puneAce([]); harta.puneRuta(null); harta.ascundeTu(true); harta.arataRaza(raza, false); if (!mutat) harta.drept(null, 15.6); return; }
    if (ec.e === 'pin') { harta.puneAce([]); harta.puneRuta(null); harta.ascundeTu(true); harta.arataRaza(raza, false); if (!mutat) harta.drept(ec.p, 17.3, 900); return; }
    if (!poz) return; harta.ascundeTu(false); if (ec.e !== 'mers') harta.tuEsti(ec.e === 'ajuns' ? ec.p : poz.p, ec.e === 'acasa' ? poz.strada : '');
    harta.liniiMetrou(ec.e === 'lista' && ec.sub === 'm' ? tab : null);
    if (ec.e === 'acasa') {
      harta.puneRuta(null); harta.arataRaza(raza);
      const a: Ace[] = !deschis ? [] : deschis.subs.flatMap(s => toate[s.id].filter(x => minute(x.d) <= raza).slice(0, 160)).map(x => ({ x, mare: x.mod === 'm' }));
      const ms = v === 'acasa' ? 340 : 850; if (bus && !mutat) rotDe.current = performance.now() + ms + 40;
      harta.puneAce(a); if (!mutat) harta.laRaza(poz.p, raza, ms, bus ? busola.current.grade ?? 0 : 0);
    }
    if (ec.e === 'lista') {
      harta.puneRuta(null); harta.arataRaza(raza);
      const top = inRaza.slice(0, 7), vezi = top.length ? top : lista.slice(0, 1), rest = vezi[0]?.poza ? [] : inRaza.slice(7, 160);
      harta.puneAce([...vezi.map(x => ({ x, mare: true, t: x.n })), ...rest.map(x => ({ x, mare: x.mod === 'm', t: x.mod === 'm' ? x.n : undefined }))]);
      if (!mutat && vezi.length) harta.incadreaza([poz.p, ...vezi.map(x => x.loc ?? x.pts[0])], { pitch: ec.sub === 'm' ? 30 : 42, max: 16.8, ms: 700 });
    }
    if (ec.e === 'loc') {
      harta.arataRaza(raza, false); harta.puneAce([...(ec.x.id[0] === 'f' ? [] : [{ x: { ...ec.x, loc: undefined, pts: [ruta && fel === 'jos' ? ruta.pts[ruta.pts.length - 1] : ec.x.pts[0]] }, mare: true, t: ec.x.n }]), ...(fel === 'tr' && cal ? cal.linii.map((e, k) => statiePeHarta(e, k)) : [])]); harta.puneRuta(ruta, 0, { alte: fel === 'tr' && cal ? bucatiDin(cal) : [], treptat: true });
      const pts = ruta?.pts ?? (fel === 'tr' ? cal?.et.flatMap(e => e.path.pts) : null) ?? null, lung = ruta?.len ?? 9999;
      if (!mutat) { if (pts) { const a = pts[0], b = pts[pts.length - 1]; harta.incadreaza(pts, { bearing: dist(a, b) > 40 ? (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI : 0, pitch: lung < 130 ? 28 : 46, max: lung < 130 ? 17.9 : 17.4, loc: 92, ms: v === 'loc' ? 750 : 950 }); } else harta.incadreaza([poz.p, undeE(ec.x)], { pitch: 40, max: 17 }); }
    }
    if (ec.e === 'drum') {
      harta.arataRaza(raza, false); const x = ec.la, pts = ruta?.pts ?? cal?.et.flatMap(e => e.path.pts) ?? null, ascuns = (a: Ace[]) => a.map(q => (q.t === ec.de?.n || q.t === x?.n ? { ...q, t: undefined } : q)), cap: Ace[] = plecDe && !aici && ec.de!.id[0] !== 'f' ? [{ x: baza.punct('de', plecDe, ec.de!.n), mare: true, t: ec.de!.n }] : [];
      // pe jos se văd și cele mai apropiate stații
      const st: Ace[] = fel === 'tr' && cal ? cal.linii.flatMap((e, k) => [statiePeHarta(e, k), statiePeHarta(e, k, true)]) : fel === 'jos' && T && gata === 'da' ? (['b', 't', 'm'] as const).flatMap(f => { const s = T.statie(f); return s && s.m < 1300 ? [semnStatie('n' + f, f, s.n, s.p)] : []; }) : [];
      harta.puneAce([...cap, ...ascuns(st), ...(x && !T?.aici && x.id[0] !== 'f' && x.id !== 'aici' ? [{ x: { ...x, loc: undefined, pts: [ruta && fel === 'jos' ? ruta.pts[ruta.pts.length - 1] : undeE(x)] }, mare: true, t: x.n }] : [])]);
      harta.puneRuta(ruta, 0, { alte: cal && fel === 'tr' ? bucatiDin(cal) : [], treptat: true });
      if (!mutat) { const o = plecDe ?? poz.p; if (pts && !T?.aici) { const a = pts[0], b = pts[pts.length - 1]; harta.incadreaza(pts, { bearing: dist(a, b) > 40 ? (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI : 0, pitch: 40, max: 17.2, loc: 92, ms: v === 'drum' ? 750 : 950 }); } else if (x && !T?.aici) harta.incadreaza([o, undeE(x)], { pitch: 40, max: 17 }); else harta.aproapeDe(o, 15.6, 46, 800); }
    }
    if (ec.e === 'mers') { harta.arataRaza(raza, false); const m = mers.current, c = m?.cal; if (m) harta.puneAce([...(semn ? [{ x: { ...semn.x, loc: undefined, pts: [semn.p] }, mare: true, t: semn.n.replace(/^\p{Ll}[\p{Ll}-]+ (?=[\p{Lu}\d])/u, '') }] : []), ...(ec.x.id[0] === 'f' ? [] : [{ x: { ...ec.x, loc: undefined, pts: [c ? c.et[c.et.length - 1].path.pts.at(-1)! : m.path.pts[m.path.pts.length - 1]] }, mare: true, t: ec.x.n }]), ...(c ? c.linii.map((e, k) => statiePeHarta(e, k)) : [])]); }
    if (ec.e === 'ajuns') { harta.puneRuta(null); harta.puneAce([]); if (!mutat) harta.aproapeDe(ec.p, ec.x.mare && ec.x.mare > 95 ? 16.2 : 17.4, 54, 1300); }
    harta.jos(ec.e === 'mers');
  }, [ec, ver, raza, cat, tab, mutat, hp, tp, sus, plat, fel, cal, gata, bus, semn?.x.id]);
  useEffect(() => { harta.onPin = x => {
      const e = R.current.ec, y = [baza.locuri, baza.statii, baza.repere].flatMap(a => a.filter(v => v.id === x.id))[0]; if (!y || ['mers', 'ajuns', 'alege', 'pin', 'start', 'drum'].includes(e.e)) return;
      if (e.e === 'loc' && e.x.id.split('+').includes(y.id)) return; mergi({ e: 'loc', x: y }, e.e === 'loc'); };
    harta.onSalvat = id => { const { deschide, salvate } = salvate2.current, s = salvate.find(q => q.id === id), e = R.current.ec; if (s && ['acasa', 'lista', 'loc'].includes(e.e) && !(e.e === 'loc' && e.x.id === 'f' + id)) deschide(s); };
    harta.onLung = p => { const e = R.current.ec.e; const gol = R.current.ec.e === 'drum' && !R.current.ec.la; if ((!['acasa', 'lista', 'loc'].includes(e) && !gol) || !baza.inZona(toLL(p))) return; navigator.vibrate?.(12); const s = baza.strada(p); if (gol) return schimba({ la: baza.punct('p' + p.map(Math.round).join('.'), p, s || 'Punct pe hartă', s ? 'Lângă ' + s : 'Pe hartă') }); mergi({ e: 'loc', x: baza.punct('p' + Math.round(p[0]) + '.' + Math.round(p[1]), p, 'Punctul ales', s ? 'Lângă ' + s : 'Pe hartă') }, e === 'loc'); }; }, []);

  const alegeSub = (id: string) => { setTab(''); mergi({ e: 'lista', sub: id }); };
  const alegeCat = (c: Cat) => (c.subs.length === 1 ? alegeSub(c.subs[0].id) : setCat(cat === c.id ? null : c.id));
  // categoria deschisă urcă la vedere, pe măsură ce se desface
  useEffect(() => {
    if (!deschis || niv === 0) return; let id = 0; const s = document.querySelector<HTMLElement>('.ecran:not(.pleaca) .scr'), e = s?.querySelector<HTMLElement>('.gr.on'); if (!s || !e) return;
    const t0 = performance.now(), de = s.scrollTop, f = () => { const t = Math.min(1, (performance.now() - t0) / 420), k = 1 - (1 - t) ** 3; s.scrollTop = de + (Math.max(0, e.offsetTop - 6) - de) * k; if (t < 1) id = requestAnimationFrame(f); }, stop = () => cancelAnimationFrame(id);
    if (e.offsetTop - de > 60 || e.offsetTop < de) f(); s.addEventListener('touchstart', stop, { once: true, passive: true }); return stop;
  }, [cat]);

  const laMine = () => { setMutat(false); if (bus) rotDe.current = performance.now() + 900; if (poz?.sursa === 'gps') cuGps(); }, laDrum = () => setUrmaresc(true);
  const recentrare = ec.e === 'mers' ? (urmaresc ? null : laDrum) : mutat && trepte ? laMine : null, cuHarta = (!!trepte && !sus && (ec.e !== 'drum' || h - safe - CAP - hp >= 200)) || ec.e === 'mers';
  const D = ec.e === 'mers' && nav && mers.current ? despre(nav, mers.current) : null;
  const masura: Masura | null = ec.e === 'acasa' || ec.e === 'lista' ? { fel: 'min', val: raza, max: 20, text: `${raza} min` } : (ec.e === 'loc' || dr) && minDrum !== null ? { fel: 'min', val: Math.min(minDrum, 240), max: scaraMin(minDrum), text: durata(minDrum) }
    : ec.e === 'mers' && nav && mers.current ? { fel: 'drum', ramas: nav.ramas, total: mers.current.path.len, mers: true } : ec.e === 'ajuns' ? { fel: 'drum', ramas: 0, total: ec.m } : null;
  const modBara: ModBara = cauta ? 'scris' : dr ? 'drum' : ec.e === 'acasa' ? 'cauta' : ec.e === 'mers' || ec.e === 'start' || ec.e === 'ajuns' ? 'fara' : 'inapoi';
  const pin = ec.e === 'pin', alegePunct = pin || ec.e === 'alege';

  return <>
    <div class={'ceata' + (ec.e === 'mers' ? ' mica' : '')} />
    {alegePunct && <Apare cls={'tinta' + (pin ? ' ac' : '') + (ridicat ? ' ridicat' : '')} key={ec.e} style={{ top: tp + (h - tp - hp) / 2 + 'px' }} intra={{ k: [{ opacity: 0, transform: 'translateY(-60px)' }, { opacity: 1, transform: 'none' }], ms: 560, e: SARE, d: 180 }} iese={pin ? coboara(-10, 160) : null}><i class="um" /><div>{pin ? <Ico n="map-pin" s={58} /> : <img src={cale('sprite/pion.png')} alt="" />}</div></Apare>}

    <Panou {...{ h, inalt: hp, trepte, niv, setNiv }} cls={ec.e === 'mers' ? 'mers' : ec.e === 'start' ? 'sta' : ''}>
      <Rigla w={w} m={masura} onVal={ec.e === 'acasa' || ec.e === 'lista' ? v => { setMutat(false); setRaza(v); } : undefined} hist={sus ? null : hist} c={ec.e === 'lista' ? (c => (c === 'tr' ? 'var(--alb)' : CUL[c]))(catOf(ec.sub)!.pin) : undefined}>{ec.e === 'mers' && D ? <Ico n={D.ico} s={18} /> : ec.e === 'ajuns' ? <Ico n={ICO[ec.fel]} s={20} /> : null}</Rigla>
      <Sursa stil={stil} />
      <div class={'ctl' + (cuHarta ? '' : ' dus')} inert={!cuHarta}>
        {recentrare && <Apare cls="unu" intra={{ k: [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'none' }], ms: 380, e: SARE }} iese={{ k: [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.6)' }], ms: 160 }}><button onClick={recentrare} aria-label="Înapoi la mine"><Ico n="gps-fix" s={24} c="var(--alb)" /></button></Apare>}
        <div class="trei"><button onClick={() => { const p = !plat; harta.vedere(p); setPlat(p); mem.set('plat', p ? '1' : '0'); }} aria-label={plat ? 'Vezi harta în 3D' : 'Vezi harta de sus'}><b key={String(plat)}>{plat ? '3D' : '2D'}</b></button><button onClick={() => deschidePeste(() => setStraturi(true))} aria-label="Alege harta"><Ico n="stack" s={24} /></button>{!DEMO && <button ref={acRef} class={bus ? 'on' : ''} aria-pressed={bus} onClick={comutaBusola} aria-label="Întoarce harta după telefon"><Ac on={bus} /></button>}</div></div>

      {ec.e === 'start' && <Ecranul key={ec.k} cls="start"><img class={'pionul' + (astept ? ' cauta' : '')} src={cale('sprite/pion-mare.webp')} alt="" /><h1>De unde pornim?</h1><p>Îți arăt ce ai în jur, în minute de mers pe jos.</p>
        <div class="st2">{!DEMO && <button class="go" onClick={cuGps} disabled={astept}>{astept ? 'Caut unde ești…' : 'Folosește locația mea'}</button>}<button class={DEMO ? 'go' : 'go alt'} onClick={() => mergi({ e: 'alege' })}>Aleg eu pe hartă</button></div>
        <small class="nota">{DEMO ? 'Pagină de probă: aici telefonul nu dă voie la GPS, așa că alegi tu punctul, iar mersul e simulat.' : 'Locația rămâne la tine în telefon, nu o trimit nicăieri.'}</small></Ecranul>}

      {alegePunct && <Ecranul key={ec.k} cls="punct"><h1 class="mic1" key={sub}>{sub.replace(/^Lângă /, '') || (pin && ec.a) || (ec.e === 'pin' ? 'Unde anume?' : 'Mută harta')}</h1><p>{pin ? 'Potrivește acul pe clădire, mutând harta.' : 'Pionul pornește de unde îl lași.'}</p>
        <div class="st2"><button class="go" onClick={pin ? pinGata : () => { const [a, b] = harta.centru(); if (!baza.inZona([a, b])) return spune('Punctul e în afara orașului pe care îl știu.'); manual(toM(a, b)); }}>{pin ? 'Aici e' : 'Pornesc de aici'}</button></div></Ecranul>}

      {ec.e === 'acasa' && poz && <Ecranul key="acasa" scr={ec.scr} cls="casa"><div class="scr"><Banda a={salvate} min={minSv} deschide={deschide} pleaca={pleaca} adauga={adauga} /><h1>{raza === 1 ? 'La un minut de tine' : `La ${raza} minute de tine`}</h1>
          {CATS.map(c => { const on = c === deschis, unic = c.subs.length === 1; return <div class={'gr' + (on ? ' on' : '')} key={c.id} style={{ '--cg': OP[c.pin] ?? CUL[c.pin], '--ct': c.pin === 'ma' ? '#2B1C00' : '#fff' }}>
            <button class="ro" aria-expanded={unic ? undefined : on} onClick={() => alegeCat(c)}><Mini k={'c-' + c.id} s={52} /><b>{c.n}</b><span>{c.subs.reduce((n, s) => n + cate(s.id), 0)}</span>{unic ? <Inainte /> : <Caret />}</button>
            {!unic && <div class="dsf" inert={!on}><div>{c.subs.map(s => { const a = toate[s.id][0]; return <button class="su" key={s.id} onClick={() => alegeSub(s.id)} disabled={!a}><div><b>{s.n}</b><small>{!a ? 'Nimic în zonă' : c.id === 'tra' ? a.n : `${a.n}, ${minute(a.d)} min`}</small></div>{c.id === 'tra' ? a && <Min n={minute(a.d)} /> : <span>{cate(s.id)}</span>}</button>; })}</div></div>}</div>; })}
          <Subsol /></div></Ecranul>}

      {ec.e === 'lista' && poz && <Lista key={ec.k} k={ec.k!} scr={ec.scr ?? 0} {...{ sub: ec.sub, raza, setRaza: v => { setMutat(false); setRaza(v); }, lista, inRaza, tab, setTab: t => { setMutat(false); setTab(t); }, are: salvatul }} alege={x => mergi({ e: 'loc', x })} />}

      {ec.e === 'loc' && poz && plan && <Locul key={ec.k} k={ec.k!} scr={ec.scr ?? 0} x={ec.x} sv={salvatul(ec.x)} {...{ plan, fel, i: F.i, ales: F.ales, gata, baza, alegeFel, cuGps }} altDe={() => { traseu(ec.x, fel === 'tr' ? F.ales : fel); cautaCapat('de'); }} gps={poz.sursa === 'gps'} setI={i => { setMutat(false); setAlg({ ...F, fel, i }); }} setAles={a => { setMutat(false); setAlg({ ...F, fel, ales: a, i: 0 }); }} simuleaza={() => porneste(ec.x, true, fel, plan, cal)} alege={x => mergi({ e: 'loc', x })} />}

      {dr && poz && <Drumul key={ec.k} k={ec.k!} scr={ec.scr ?? 0} {...{ la: dr.la, cu: dr.cu, i: dr.i, T, plan: planT, baza, gata, aici, salvate }} gps={poz.sursa === 'gps'} recente={rec} alege={x => schimba({ la: x })} setCu={cu => { mem.set('cu', cu); schimba({ cu }); }} setI={i => schimba({ i })} cauta={() => cautaCapat('la')}
        deschide={s => schimba({ la: locDin(s) })} alegeRecent={r => { const x = regaseste(baza, r); tineMinte(x); schimba({ la: x }); }} simuleaza={() => porneste(dr.la!, true, fel, planT!, cal, false, T!.de)} />}

      {D && nav && <JosMers {...{ d: D, nav, min: minRamase(nav), acc, sim: mers.current!.sim, urcat }} stop={inapoi} coborat={() => etapa(mers.current!.i + 1)} />}

      {ec.e === 'ajuns' && <Sosire k={ec.k!} key={ec.k} {...ec} vazute={h > 700 ? ec.vazute : []} sv={salvatul(ec.x)} inapoi={!cuInapoi ? null : () => { const s = salvate.find(s => dist(pozSv(s), ec.plec) < 60); mergi({ e: 'loc', x: s ? locDin(s) : baza.punct('i' + ec.plec.map(Math.round).join('.'), ec.plec, 'De unde ai plecat', adresaLa(ec.plec) || 'Pe hartă') }, true); }} />}
    </Panou>

    {ec.e === 'loc' && plan && <Apare cls="cta" key="loc" intra={urca(40, 460, 80)} iese={coboara(30, 160)}>{minDrum !== null && <button class="go" onClick={() => porneste(ec.x, poz!.sursa !== 'gps', fel, plan, cal)}>{poz!.sursa === 'gps' ? 'Pornește' : 'Arată-mi drumul'}</button>}<button class={'pt' + (salvatul(ec.x) ? ' am' : '')} onClick={() => deschideFoaia(ec.x)} aria-label={salvatul(ec.x) ? 'Modifică locul salvat' : 'Salvează locul'}><i key={salvatul(ec.x) ? 'da' : 'nu'}><Ico n={salvatul(ec.x) ? 'star' : 'star-bold'} /></i></button>{!DEMO && ec.x.tel && <a href={'tel:' + ec.x.tel} aria-label="Sună"><Ico n="phone" /></a>}{ec.x.web && <a href={ec.x.web} target="_blank" rel="noopener" aria-label="Site"><Ico n="globe-simple" /></a>}</Apare>}
    {dr?.la && minDrum !== null && <Apare cls="cta" key="drum" intra={urca(40, 460, 80)} iese={coboara(30, 160)}><button class="go" onClick={() => porneste(dr.la!, !aici || poz!.sursa !== 'gps', fel, planT!, cal, false, T!.de)}>{aici && poz!.sursa === 'gps' ? 'Pornește' : 'Arată-mi drumul'}</button></Apare>}
    {ec.e === 'ajuns' && <Apare cls="cta" key="ajuns" intra={urca(40, 460, 240)} iese={coboara(30, 160)}>{ec.sim && poz?.sursa === 'gps' && dist(ec.plec, poz.p) < 60 ? <><button class="go" onClick={() => { const p = planuri(ec.x, ec.ales); porneste(ec.x, false, ec.fel, p, p.tr[0] ?? null, true); }}>Pornește pe bune</button><button class="go alt ing" onClick={acasa}>Gata</button></> : <><button class="go" onClick={acasa}>Gata</button>{!salvatul(ec.x) && <button class="pt" onClick={() => deschideFoaia(ec.x)} aria-label="Salvează locul"><Ico n="star-bold" /></button>}</>}</Apare>}
    {D && <Directia d={D} />}

    {cauta && <Cautare baza={baza} poz={!!poz} gps={poz?.sursa === 'gps' && !astept} q={scris} inp={inp} adaug={adaug?.fel ?? null} capat={capat} aici={() => puneCapat(null)} salvate={salvate} recente={rec} deschide={s => (capat ? puneCapat(locDin(s)) : deschide(s))} alege={x => { if (capat) return puneCapat(x); if (adaug) return potriveste(x.pts[0], x.id[0] === 'a' ? x.n : x.sub ? x.a || x.n : ''); tineMinte(x); baza.masoara(x); mergi({ e: 'loc', x }); }} alegeRecent={r => { const x = regaseste(baza, r); if (capat) return puneCapat(x); if (adaug) return potriveste(x.pts[0], x.a || x.n); tineMinte(x); baza.masoara(x); mergi({ e: 'loc', x }); }} uita={() => { uitaRecente(); setRec([]); }}
      cuGps={() => { if (adaug) return potriveste(poz!.p); inchidePeste(); setMutat(false); cuGps(); }} punct={() => (capat ? mergi({ e: 'pin', fel: 'alt', capat, p: (c => (c ? undeE(c) : poz!.p))(capat === 'de' ? dr?.de ?? null : dr?.la ?? null), a: '' }) : adaug ? potriveste(poz?.p ?? [0, 0]) : mergi({ e: 'alege' }))} />}
    <Bara {...{ mod: modBara, w, q: scris, setQ: setScris, inp, adaug: adaug?.fel ?? null, capat, deschide: cautaAcum }} inapoi={cauta ? inchidePeste : inapoi} traseu={() => { setRec(recente()); traseu(); }}><Capete de={numeDe} la={dr?.la?.n ?? ''} on={modBara === 'drum'} cauta={cautaCapat} inverseaza={inverseaza} /></Bara>

    {straturi && <Straturi {...{ stil, plat }} inchide={inchidePeste} alege={s => { harta.tema(document.documentElement.classList.contains('noapte'), s); setStil(s); mem.set('stil', s); }} vedere={p => { harta.vedere(p); setPlat(p); mem.set('plat', p ? '1' : '0'); }} />}
    {foaie && <Nume f={foaie} are={f => salvate.some(s => s.fel === f && s.id !== foaie.id)} gata={foaieGata} inchide={inchidePeste} muta={() => { const f = foaie; mergi({ e: 'pin', fel: f.fel, id: f.id, p: f.p, a: f.a }); }} sterge={() => { const f = foaie, v = salvate.filter(s => s.id !== f.id); ec.e === 'loc' && ec.x.id !== 'f' + f.id ? inchidePeste() : acasa(); pastreaza(v, `Am șters „${f.n}”.`); }} />}
    {mesaj ? <Mesaj key={mesaj.k} inchide={tace} cls={(ec.e === 'mers' ? 'jos ' : '') + (mesaj.bun ? 'bun' : '')}>{mesaj.bun && <Ico n="check-circle" s={21} />}<span>{mesaj.t}</span></Mesaj> : astept && ec.e !== 'start' && ec.e !== 'mers' && ec.e !== 'ajuns' && !cauta && <Mesaj key="astept" cls="cauta-te"><i class="rotita" /><span>Caut unde ești</span></Mesaj>}
  </>;
}
const scaraMin = (m: number) => (m <= 20 ? 20 : m <= 40 ? 40 : m <= 60 ? 60 : m <= 120 ? 120 : 240);
/** stația în care urci sau cobori, ca ac pe hartă */
const semnStatie = (id: string, f: EtLinie['l']['f'], n: string, p: P): Ace => ({ x: { id, fel: 'statie', n, sub: f, mod: f, tag: '', a: '', tel: '', web: '', pts: [p], linii: [], d: 0 }, mare: true, t: n });
const statiePeHarta = (e: EtLinie, k = 0, jos = false): Ace => semnStatie((jos ? 'j' : 'h') + k, e.l.f, jos ? e.la : e.de, jos ? e.path.pts[e.path.pts.length - 1] : e.path.pts[0]);
