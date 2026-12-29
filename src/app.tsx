import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { CATS, DEMO, FEL, cale, catOf, plain, subOf, url, type Baza, type Cat, type Loc } from './date';
import { dist, minute, toLL, toM, type P, type Path } from './graf';
import { Urmarire, durata, indicatii, metri, punct, type Pas, type Stare } from './ghid';
import { Harta, LINII, type Ace } from './harta';
import { Banda, Insigna, Nume, type Foaie, type MinSv } from './locurile';
import { indicatiiAuto, secRamase, type DrumAuto } from './masina';
import { mem } from './mem';
import { Feluri, ICO, ICOV, Nr, Pasi, VEH, Variante, bucatiDin, culLinie, cuModuri, minAuto, minPlan, statii, type Fel, type Plan } from './mod';
import { citeste, nou, ordine, poz as pozSv, scrie, NUME, type FelSalvat, type Salvat } from './salvate';
import type { Ales, Calatorie, EtLinie } from './transport';
import { Panou, type Niv } from './panou';
import type { Stil } from './stiluri';
import { Ac, Caret, Ico, Inapoi, Inchide, Lupa, Mini, Sageata } from './icoane';
import { Busola, Gps, Simulare, Treaz, type Citire, type EroareGps } from './loc';
import { Drum, Rigla } from './rigla';

type Ecran = { e: 'start' } | { e: 'alege' } | { e: 'acasa' } | { e: 'lista'; sub: string } | { e: 'loc'; x: Loc } | { e: 'pin'; fel: FelSalvat; id?: string; p: P } | { e: 'mers'; x: Loc; sim: boolean } | { e: 'ajuns'; x: Loc; m: number; min: number; sim: boolean; fel: Fel; rest: number };
/** ce se întâmplă acum pe drum; la transport, i = a câta bucată și faza = aștepți sau ești în vehicul */
interface Mersul { u: Urmarire; path: Path; x: Loc; total: number; t0: number; sim: boolean; vis: number; bear: number; raw: P; off: number; fel: Fel; auto?: DrumAuto; cal?: Calatorie; i: number; faza: '' | 'astept' | 'in'; urcat: number; de: P | null }
interface Poz { p: P; acc: number; sursa: 'gps' | 'manual'; strada: string }
const ora = (peste = 0) => new Date(Date.now() + peste * 60000).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
const CUL: Record<string, string> = { re: 'var(--rosu)', ma: 'var(--ambra)', tr: 'var(--alb)', fa: 'var(--verde)', vz: 'var(--pruna)', al: 'var(--gri)' };
const MSG: Record<EroareGps, string> = {
  refuzat: /iPhone|iPad/.test(navigator.userAgent) ? 'Nu am voie să folosesc locația. O pornești din Configurări, Aplicații, Safari, Localizare. Până atunci alege un punct pe hartă.' : 'Nu am voie să folosesc locația. O pornești din setările browserului. Până atunci alege un punct pe hartă.',
  indisponibil: 'Nu găsesc semnal GPS. Încearcă afară, sub cerul liber, sau alege un punct pe hartă.',
  lipsa: 'Browserul acesta nu dă acces la locație. Alege un punct pe hartă.',
};

const OP: Record<string, string> = { tr: 'var(--op)', re: 'var(--opr)', vz: '#8E2A5D' };
const Min = ({ n, mic }: { n: number; mic?: boolean }) => <span class={'mi' + (mic ? ' s' : '')}>{n < 90 ? <><b>{n}</b>min</> : <><b>{Math.floor(n / 60)}</b>h{n % 60 > 0 && <> <b>{n % 60}</b></>}</>}</span>;
const Linii = ({ x, max = 99 }: { x: Loc; max?: number }) => <span class="lns">{x.linii.slice(0, max).map(l => <i class={'ln' + (LINII[l] ? '' : ' n')} style={LINII[l] ? { background: LINII[l], color: l === 'M1' ? '#12141C' : '#fff' } : undefined}>{l}</i>)}{x.linii.length > max && <em>+{x.linii.length - max}</em>}</span>;

export function App({ baza, harta }: { baza: Baza; harta: Harta }) {
  const [st, setSt] = useState<Ecran[]>([{ e: 'start' }]);
  const ec = st[st.length - 1];
  const [raza, setRaza] = useState(10), [cat, setCat] = useState<string | null>(null), [tab, setTab] = useState('');
  const [poz, setPoz] = useState<Poz | null>(null), [ver, setVer] = useState(0);
  const [cauta, setCauta] = useState(false), [toast, setToast] = useState(''), [mutat, setMutat] = useState(false), [astept, setAstept] = useState(false), [niv, setNiv] = useState<Niv>(1);
  const [plat, setPlat] = useState(harta.plat), [stil, setStil] = useState<Stil>(harta.stil), [straturi, setStraturi] = useState(false);
  const [dim, setDim] = useState(() => { const a = document.getElementById('app')!; return { w: a.clientWidth, h: a.clientHeight }; });
  const [nav, setNav] = useState<Stare | null>(null), [acc, setAcc] = useState(0), [urmaresc, setUrmaresc] = useState(true);
  const gps = useRef(new Gps()), sim = useRef(new Simulare()), treaz = useRef(new Treaz());
  const mers = useRef<Mersul | null>(null);
  // cu ce mergi; alegerea ține cât stai pe același loc
  const [gata, setGata] = useState<'' | 'da' | 'nu'>(cuModuri ? '' : 'nu'), [alg, setAlg] = useState<{ id: string; fel: Fel | null; ales: Ales; i: number }>({ id: '', fel: null, ales: '', i: 0 });
  // locurile salvate
  const [salvate, setSalvate] = useState<Salvat[]>(citeste), [minSv, setMinSv] = useState<MinSv>({}), [adaug, setAdaug] = useState<{ fel: FelSalvat; id?: string } | null>(null), [foaie, setFoaie] = useState<(Foaie & { p: P }) | null>(null);
  const dupaGps = useRef<(() => void) | null>(null);
  // busola
  const busola = useRef(new Busola()), [bus, setBus] = useState(false), rotDe = useRef(Infinity), acRef = useRef<HTMLButtonElement>(null), spusSlab = useRef(false);
  const R = useRef({ poz, ec, urmaresc }); R.current = { poz, ec, urmaresc };

  useEffect(() => { const a = document.getElementById('app')!, o = new ResizeObserver(() => setDim({ w: a.clientWidth, h: a.clientHeight })); o.observe(a); return () => o.disconnect(); }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 5200); return () => clearTimeout(t); }, [toast]);

  // ---------------------------------------------------------------- înainte și înapoi, inclusiv cu gestul din browser
  const stRef = useRef(st); stRef.current = st;
  const mergi = useCallback((e: Ecran, inloc = false) => { const s = inloc ? [...stRef.current.slice(0, -1), e] : [...stRef.current, e]; stRef.current = s; setSt(s); setNiv(1); setMutat(false); if (!DEMO) inloc ? history.replaceState({ n: s.length }, '') : history.pushState({ n: s.length }, ''); }, []);
  const lui = (n: number) => { setCauta(false); setStraturi(false); setFoaie(null); setAdaug(null); if (R.current.ec.e === 'mers') opreste(); if (n > 0 && n < stRef.current.length) { stRef.current = stRef.current.slice(0, n); setSt(stRef.current); setNiv(1); setMutat(false); } };
  const inapoi = useCallback(() => (DEMO ? lui(stRef.current.length - 1) : history.back()), []);
  const acasa = useCallback(() => { const s: Ecran[] = [{ e: 'acasa' }]; stRef.current = s; setSt(s); setNiv(1); setMutat(false); if (!DEMO) history.replaceState({ n: 1 }, ''); }, []);
  useEffect(() => {
    if (DEMO) return; const f = (ev: PopStateEvent) => lui(Math.max(1, ev.state?.n ?? 1));
    history.replaceState({ n: 1 }, ''); addEventListener('popstate', f); return () => removeEventListener('popstate', f);
  }, []);

  // ---------------------------------------------------------------- unde ești
  const aseaza = useCallback((p: P, a: number, sursa: 'gps' | 'manual') => {
    if (!baza.porneste(p)) return false;
    const strada = baza.strada(p); setPoz({ p, acc: a, sursa, strada }); harta.tuEsti(p, strada); harta.contururi(baza.contururi()); setVer(v => v + 1); return true;
  }, []);
  const citire = useCallback((c: Citire) => {
    const p = toM(c.lon, c.lat), { poz, ec } = R.current;
    if (ec.e === 'mers' && !ec.sim) return pasMers(p, c.acc);
    if (!baza.inZona([c.lon, c.lat])) {
      setAstept(false); gps.current.stop(); setToast('Ești în afara zonei. Aplicația acoperă Bucureștiul și marginile lui. Alege un punct pe hartă ca s-o încerci.'); dupaGps.current = null;
      if (!poz) mergi({ e: 'start' }, true); return;
    }
    setAstept(false);
    if (!poz || poz.sursa !== 'gps' || dist(poz.p, p) > 25 || c.acc < poz.acc * .5) { if (!aseaza(p, c.acc, 'gps')) return setToast('Nu găsesc nicio stradă lângă tine.'); if (R.current.ec.e === 'start') acasa(); }
    const f = dupaGps.current; dupaGps.current = null; if (f) setTimeout(f, 0);
  }, []);
  const eroare = useCallback((e: EroareGps) => { setAstept(false); dupaGps.current = null; if (R.current.ec.e === 'mers') { setToast('Am pierdut semnalul GPS. Îl caut în continuare.'); return; } setToast(MSG[e]); if (!R.current.poz) mergi({ e: 'start' }, true); }, []);
  const cuGps = useCallback(() => { mem.set('mod', 'gps'); setAstept(true); gps.current.start(citire, eroare); }, []);
  const manual = useCallback((p: P) => { if (!aseaza(p, 0, 'manual')) return setToast('Aici nu e nicio stradă. Mută puțin harta.'); gps.current.stop(); mem.set('mod', 'manual'); mem.set('punct', p.join()); acasa(); }, []);
  useEffect(() => {
    const m = DEMO ? '' : mem.get('mod'), q = mem.get('punct')?.split(',').map(Number);
    if (m === 'gps') { cuGps(); } else if (m === 'manual' && q?.length === 2 && q.every(isFinite) && aseaza(q as P, 0, 'manual')) acasa();
    harta.onMuta = () => { setMutat(true); setUrmaresc(false); rotDe.current = Infinity; };
    harta.map.on('rotate', () => acRef.current?.style.setProperty('--ac', -harta.rotatie + 'deg'));
    harta.puneSalvate(salvate); if (cuModuri) harta.gata.then(() => baza.moduri()).then(() => setGata('da'), () => setGata('nu')).then(() => baza.pregateste());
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
  const F = ec.e === 'loc' && alg.id === ec.x.id ? alg : { id: ec.e === 'loc' ? ec.x.id : '', fel: null, ales: '' as Ales, i: 0 }, fel: Fel = F.fel ?? (plan ? implicit(plan) : 'jos'), cal = plan?.tr[F.i] ?? null;
  const ruta = !plan ? null : fel === 'jos' ? plan.jos : fel === 'auto' ? plan.auto : null, minDrum = plan ? minPlan(plan, fel, F.i) : null;
  const alegeFel = (f: Fel) => { if (plan?.jos && plan.jos.len > 2400) mem.set('departe', f); setMutat(false); setAlg({ ...F, fel: f }); };
  const pasi = useMemo(() => (!ruta || ec.e !== 'loc' ? [] : fel === 'auto' ? indicatiiAuto(ruta as DrumAuto, baza.strazi, `Ai ajuns la ${ec.x.n}`) : indicatii(ruta, baza.strazi, `Ai ajuns la ${ec.x.n}`)), [ruta]);

  function porneste(x: Loc, simulat: boolean, f: Fel, p: Plan, c: Calatorie | null) {
    const path = f === 'auto' ? p.auto : f === 'jos' ? p.jos : c?.et[0].path; if (!path) return setToast('Nu găsesc un drum până acolo.');
    const m: Mersul = { u: null!, path, x, total: path.len, t0: Date.now(), sim: simulat, vis: 0, bear: 0, raw: path.pts[0], off: 0, fel: f, i: 0, faza: '', urcat: 0, de: null, ...(f === 'auto' ? { auto: p.auto! } : {}), ...(f === 'tr' ? { cal: c!, total: c!.et.reduce((s, e) => s + e.path.len, 0) } : {}) };
    mers.current = m; if (f === 'jos' && mem.get('busola') === '1' && !busola.current.pornita) pornesteBusola(true);
    f === 'tr' ? etapa(0) : drum(path); m.bear = m.u.curs();
    setUrmaresc(true); setAcc(0); mergi({ e: 'mers', x, sim: simulat }); treaz.current.start(); R.current.ec = { e: 'mers', x, sim: simulat };
  }
  /** începe să urmărească un traseu: tot drumul sau, la transport, o bucată din el */
  function drum(path: Path, dest?: string) {
    const m = mers.current!, a = m.fel === 'auto', et = m.cal?.et[m.i]; m.path = path; m.vis = 0; harta.zn = a ? 16.5 : et?.fel === 'linie' ? 15.8 : 17.4;
    const text = dest ?? `Ai ajuns la ${m.x.n}`, pasi = a ? indicatiiAuto(m.auto!, baza.strazi, text) : et?.fel === 'linie' ? [{ at: path.len, len: 0, dir: 'sosire' as const, street: '', text }] : indicatii(path, baza.strazi, text);
    m.u = new Urmarire(path, pasi, a || et?.fel === 'linie'); setNav(m.u.update(path.pts[0], 5));
    if (m.sim && m.faza !== 'astept') {
      const e = et?.fel === 'linie' ? et : null, d = m.auto, interp = (x: number[], y: number[], v: number) => { let i = 1; while (i < x.length - 1 && x[i] < v) i++; const l = x[i] - x[i - 1]; return y[i - 1] + (y[i] - y[i - 1]) * (l > 0 ? Math.max(0, (v - x[i - 1]) / l) : 1); };
      sim.current.start(path, c => pasMers(toM(c.lon, c.lat), c.acc), e ? min => interp(e.tm, e.at, min) : d ? min => (min * 60 >= d.sec[d.sec.length - 1] ? path.len + 50 * (min * 60 - d.sec[d.sec.length - 1]) : interp(d.sec, d.cum, min * 60)) : undefined);
    }
  }
  function etapa(i: number) {
    const m = mers.current!, c = m.cal!; sim.current.stop(); if (i >= c.et.length) return sosit();
    const e = c.et[i]; m.i = i; m.faza = e.fel === 'linie' ? 'astept' : ''; m.de = null; drum(e.path, e.fel === 'mers' && i < c.et.length - 1 ? `Ai ajuns la stația ${e.spre}` : undefined);
    if (m.sim && e.fel === 'linie') setTimeout(() => { if (mers.current === m && m.i === i && m.faza === 'astept') urcat(); }, 3200);
  }
  function urcat() { const m = mers.current; if (!m?.cal) return; m.faza = 'in'; m.urcat = Date.now(); drum(m.path); }
  function sosit() {
    const m = mers.current!, e: Ecran = { e: 'ajuns', x: m.x, m: m.total, min: Math.max(1, m.sim ? (m.auto ? minAuto(m.auto) : m.cal ? m.cal.min : m.total / 80) : (Date.now() - m.t0) / 60000), sim: m.sim, fel: m.fel, rest: m.auto?.rest ?? 0 }, p = m.raw; opreste();
    if (!m.sim) aseaza(p, 15, 'gps'); mergi(e, true);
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
    const ocol = (d: Path) => { m.total = Math.max(1, m.total - m.path.len + s.along + d.len); }; // totalul ține minte și ce ai mers până aici
    if (s.pierdut && !m.sim) {
      if (m.fel === 'auto') { const d = baza.auto!.traseu(p, m.x.pts, directia(p, m)); if (d) { m.auto = d; ocol(d); drum(d); setNav(m.u.update(p, a)); setToast('Am refăcut traseul.'); return; } }
      else if (m.cal) { const f = baza.graf.field(p, 5000), end = m.path.pts[m.path.pts.length - 1], z = baza.graf.snap(end, 160), d = f && z && baza.graf.path(f, z, end); if (d) { ocol(d); drum(d, e && m.i < m.cal.et.length - 1 ? `Ai ajuns la stația ${(e as { spre: string }).spre}` : undefined); setNav(m.u.update(p, a)); setToast('Am refăcut traseul.'); return; } }
      else if (aseaza(p, a, 'gps')) { const d = baza.traseu(m.x); if (d) { ocol(d); drum(d); setNav(m.u.update(p, a)); setToast('Ai luat-o pe altă stradă. Am refăcut traseul.'); return; } }
    }
    m.de = !m.de || dist(m.de, p) > 25 ? p : m.de; setNav(s);
  }
  /** încotro mergi cu mașina, din ultimele două poziții */
  const directia = (p: P, m: Mersul) => (m.de && dist(m.de, p) > 8 ? (Math.atan2(p[0] - m.de[0], p[1] - m.de[1]) * 180) / Math.PI : undefined);
  function opreste() { mers.current = null; sim.current.stop(); treaz.current.stop(); }
  /** minute până la capăt, cu tot ce mai urmează */
  function minRamase(s: Stare): number {
    const m = mers.current!; if (m.auto) return secRamase(m.auto, s.along) / 60; if (!m.cal) return s.ramas / 80;
    const e = m.cal.et[m.i], apoi = m.cal.et.slice(m.i + 1).reduce((t, x) => t + x.min + (x.fel === 'linie' ? x.asteapta : 0), 0);
    return apoi + (e.fel === 'mers' ? s.ramas / 80 : m.faza === 'astept' ? e.asteapta + e.min : e.min * (s.ramas / Math.max(1, e.path.len)));
  }
  useEffect(() => {
    if (ec.e !== 'mers') return; let id = 0, last = performance.now(), draw = 0, sec = 0;
    const f = (t: number) => {
      id = requestAnimationFrame(f); const m = mers.current, dt = t - last; if (!m || dt < 24) return; last = t; const e = m.cal?.et[m.i], lin = e?.fel === 'linie' ? e : null;
      if (lin?.l.f === 'm' && m.faza === 'in' && !m.sim && t - sec > 1000) { // sub pământ: după minutele din orar
        sec = t; const min = (Date.now() - m.urcat) / 60000; let i = 1; while (i < lin.tm.length - 1 && lin.tm[i] < min) i++; const l = lin.tm[i] - lin.tm[i - 1], a = Math.min(m.path.len - 2, lin.at[i - 1] + (lin.at[i] - lin.at[i - 1]) * Math.max(0, Math.min(1, l ? (min - lin.tm[i - 1]) / l : 1)));
        m.u.along = a; m.off = 0; setNav(n => n && { ...n, along: a, ramas: m.path.len - a });
      }
      m.vis += (m.u.along - m.vis) * (1 - Math.exp(-dt / (m.auto ? 700 : 480))); if (Math.abs(m.u.along - m.vis) > (m.auto || lin ? 400 : 90)) m.vis = m.u.along;
      const g = busola.current.grade, cb = g !== null && !m.auto && m.faza !== 'in', c = cb ? g : m.u.curs(); let d = ((c - m.bear + 540) % 360) - 180; m.bear += d * (1 - Math.exp(-dt / (cb ? 160 : 700)));
      const q = m.off > (m.auto ? 32 : 22) ? m.raw : punct(m.path, m.vis); harta.tuEsti(q);
      if (R.current.urmaresc) harta.urmareste(cb ? q : punct(m.path, Math.min(m.path.len, m.vis + (m.auto ? 45 : lin ? 30 : 12))), m.bear, dt, lin ? 45 : 60);
      if (t - draw > 220) { draw = t; harta.puneRuta(m.path, m.vis, m.cal ? { ...(lin ? { c: culLinie(lin.l) } : {}), alte: bucatiDin(m.cal, m.i + 1) } : {}); }
    };
    id = requestAnimationFrame(f); return () => cancelAnimationFrame(id);
  }, [ec.e]);

  // ---------------------------------------------------------------- busola
  async function pornesteBusola(tacut = false) {
    const er = await busola.current.start((g, slab) => {
      harta.busola(g); const { poz, ec } = R.current;
      if (ec.e === 'acasa' && poz && performance.now() > rotDe.current) harta.dupaTelefon(poz.p, g);
      if (slab && !spusSlab.current) { spusSlab.current = true; setToast('Busola nu e sigură aici. Mișcă telefonul în formă de 8 ca s-o reglezi.'); }
    });
    if (er) { if (!tacut) setToast(er === 'refuzat' ? 'Nu am voie să folosesc busola. Închide de tot aplicația, deschide-o din nou și apasă „Permite” când te întreabă.' : 'Telefonul acesta nu îmi dă date de la busolă.'); if (er === 'refuzat') mem.set('busola', '0'); return; }
    mem.set('busola', '1'); setBus(true); setUrmaresc(true); if (R.current.ec.e === 'acasa') { setMutat(false); rotDe.current = performance.now() + 500; }
  }
  const comutaBusola = () => {
    if (!bus) return void pornesteBusola();
    busola.current.stop(); harta.busola(null); setBus(false); mem.set('busola', '0'); rotDe.current = Infinity; if (ec.e !== 'mers') harta.map.easeTo({ bearing: 0, duration: 400 });
  };

  // ---------------------------------------------------------------- locuri salvate
  const locDin = (s: Salvat): Loc => baza.punct('f' + s.id, pozSv(s), s.n, s.a || 'Loc salvat');
  const salvatul = (x: Loc) => salvate.find(s => x.id === 'f' + s.id) ?? null;
  const pune = (a: Salvat[], text: string) => { const ok = scrie(a); setSalvate(a); harta.puneSalvate(a); setToast(ok ? text : 'Telefonul nu mă lasă să păstrez locul. Dacă ești în navigare privată, deschide pagina normal.'); };
  const deschide = (s: Salvat) => mergi({ e: 'loc', x: locDin(s) }, R.current.ec.e === 'loc');
  const pleaca = (s: Salvat) => {
    const x = locDin(s), da = () => { const p = planuriRef.current(x), f = implicit(p); mergi({ e: 'loc', x }); porneste(x, R.current.poz!.sursa !== 'gps', f, p, p.tr[0] ?? null); };
    if (poz!.sursa === 'gps' || DEMO) da(); else { dupaGps.current = () => da(); cuGps(); }
  };
  const planuriRef = useRef(planuri); planuriRef.current = planuri;
  const salvate2 = useRef({ deschide, salvate }); salvate2.current = { deschide, salvate };
  const adauga = (fel: FelSalvat) => { setAdaug({ fel }); setCauta(true); };
  /** după ce ai ales locul: întâi potrivești acul pe clădire */
  const potriveste = (p: P) => { const a = adaug ?? { fel: 'alt' as FelSalvat }; setCauta(false); setAdaug(null); mergi({ e: 'pin', ...a, p }); };
  const adresaLa = (p: P) => { const s = baza.strada(p); return s ? 'Lângă ' + s : ''; };
  const pinGata = () => {
    if (ec.e !== 'pin') return; const c = harta.centru(); if (!baza.inZona(c)) return setToast('Punctul e în afara zonei acoperite.'); const p = toM(...c), a = adresaLa(p);
    if (ec.id) { const v = salvate.map(s => (s.id === ec.id ? { ...s, ll: c.map(q => Math.round(q * 1e6) / 1e6) as P, a } : s)); pune(v, 'Am mutat locul.'); acasa(); }
    else if (ec.fel === 'alt') setFoaie({ fel: 'alt', n: '', a, p }); else { pune(nou(salvate, ec.fel, '', p, a), `Am salvat „${NUME[ec.fel]}”.`); acasa(); }
  };
  const foaieGata = (fel: FelSalvat, n: string) => {
    const f = foaie!; setFoaie(null);
    if (f.id) { pune(ordine(salvate.filter(s => s.id === f.id || fel === 'alt' || s.fel !== fel).map(s => (s.id === f.id ? { ...s, fel, n: fel === 'alt' ? n.trim() : NUME[fel] } : s))), 'Am salvat.'); acasa(); }
    else { pune(nou(salvate, fel, n, f.p, f.a), `Am salvat „${fel === 'alt' ? n.trim() : NUME[fel]}”.`); acasa(); }
  };
  // minutele de pe carduri se calculează pe rând, ca pagina să rămână iute
  useEffect(() => {
    if (ec.e !== 'acasa' || !poz || (cuModuri && !gata)) return; let viu = true; setMinSv({});
    (async () => { for (const s of salvate) { await new Promise(r => setTimeout(r, 30)); if (!viu) return; const p = planuriRef.current(locDin(s)), f = implicit(p), m = minPlan(p, f); setMinSv(o => ({ ...o, [s.id]: m === null ? null : { f, min: m } })); } })();
    return () => { viu = false; };
  }, [salvate, ver, gata, ec.e]);

  // ---------------------------------------------------------------- liste și numere
  const deschis = cat && CATS.find(c => c.id === cat) || null;
  const toate = useMemo(() => { const o: Record<string, Loc[]> = {}; for (const c of CATS) for (const s of c.subs) o[s.id] = poz ? baza.lista(s.id) : []; return o; }, [ver]);
  const cate = (id: string) => { const a = toate[id]; let n = 0; while (n < a.length && minute(a[n].d) <= raza) n++; return n; };
  const lista = useMemo(() => (ec.e === 'lista' && poz ? baza.lista(ec.sub, tab) : []), [ec, tab, ver]);
  const inRaza = useMemo(() => lista.filter(x => minute(x.d) <= raza), [lista, raza]);

  // ---------------------------------------------------------------- panoul și harta
  const { w, h } = dim, cs = getComputedStyle(document.documentElement), safe = parseFloat(cs.getPropertyValue('--sus')) || 0, sb = parseFloat(cs.getPropertyValue('--jos')) || 0;
  // cât de înalt e panoul: strâns, la mijloc, întins
  const trepte = useMemo((): [number, number, number] => ec.e === 'acasa' ? [92 + sb, Math.round(h * (deschis ? .62 : .5)), h - 128 - safe]
    : ec.e === 'lista' ? [102 + sb, Math.round(h * .54), h - 70 - safe] : ec.e === 'loc' ? [202 + sb, Math.round(Math.max(h * .54, cuModuri ? Math.min(424, h - 196) : 392)), h - 78 - safe] : [0, 0, 0], [ec.e, h, !!deschis, safe, sb]);
  const hp = trepte[1] ? trepte[niv] : ec.e === 'start' ? (DEMO ? 262 : 330) : ec.e === 'alege' ? 150 : ec.e === 'pin' ? 150 + sb : ec.e === 'mers' ? 70 + sb : ec.e === 'ajuns' ? Math.round(Math.max(h * .52, 380)) : 0, sus = trepte[1] > 0 && niv === 2;
  const tp = ec.e === 'mers' ? 84 + safe : ec.e === 'acasa' ? 100 + safe : 54 + safe;
  const vazut = useRef('');
  useEffect(() => {
    if (sus) return; harta.padding(tp, hp, ec.e === 'lista' || ec.e === 'loc' ? 50 : 0);
    if (ec.e === 'start') { harta.puneAce([]); harta.puneRuta(null); harta.liniiMetrou(null); harta.map.jumpTo({ center: toLL([-60, 60]), zoom: 14.3, pitch: 50, bearing: -18, padding: { top: 0, bottom: hp, left: 0, right: 0 } }); return; }
    if (ec.e === 'alege') { harta.puneAce([]); harta.ascundeTu(true); harta.arataRaza(raza, false); harta.map.easeTo({ zoom: 15.4, pitch: 0, bearing: 0, padding: { top: tp, bottom: hp, left: 0, right: 0 }, duration: 500 }); return; }
    if (ec.e === 'pin') { harta.puneAce([]); harta.puneRuta(null); harta.arataRaza(raza, false); if (!mutat) harta.map.jumpTo({ center: toLL(ec.p), zoom: 17.3, pitch: 0, bearing: 0, padding: { top: tp, bottom: hp, left: 0, right: 0 } }); return; }
    if (!poz) return; harta.ascundeTu(false); harta.tuEsti(poz.p, ec.e === 'acasa' ? poz.strada : '');
    harta.liniiMetrou(ec.e === 'lista' && ec.sub === 'm' ? tab : null);
    if (ec.e === 'acasa') {
      harta.puneRuta(null); harta.arataRaza(raza);
      const a: Ace[] = !deschis ? [] : deschis.subs.flatMap(s => toate[s.id].filter(x => minute(x.d) <= raza).slice(0, 160)).map(x => ({ x, mare: x.mod === 'm' }));
      const ms = vazut.current === 'acasa' ? 260 : 700; if (bus && !mutat) rotDe.current = performance.now() + ms + 40;
      harta.puneAce(a); if (!mutat) harta.laRaza(poz.p, raza, ms, bus ? busola.current.grade ?? 0 : 0);
    }
    if (ec.e === 'lista') {
      harta.puneRuta(null); harta.arataRaza(raza);
      const top = inRaza.slice(0, 7), vezi = top.length ? top : lista.slice(0, 1), rest = vezi[0]?.poza ? [] : inRaza.slice(7, 160);
      harta.puneAce([...vezi.map(x => ({ x, mare: true, t: x.n })), ...rest.map(x => ({ x, mare: x.mod === 'm', t: x.mod === 'm' ? x.n : undefined }))]);
      if (!mutat && vezi.length) harta.incadreaza([poz.p, ...vezi.map(x => x.loc ?? x.pts[0])], { pitch: ec.sub === 'm' ? 30 : 42, max: 16.2, ms: 500 });
    }
    if (ec.e === 'loc') {
      harta.arataRaza(raza, false); harta.puneAce([...(ec.x.id[0] === 'f' ? [] : [{ x: { ...ec.x, loc: undefined, pts: [ruta && fel === 'jos' ? ruta.pts[ruta.pts.length - 1] : ec.x.pts[0]] }, mare: true, t: ec.x.n }]), ...(fel === 'tr' && cal ? cal.linii.map(e => statiePeHarta(e)) : [])]); harta.puneRuta(ruta, 0, { alte: fel === 'tr' && cal ? bucatiDin(cal) : [] });
      const pts = ruta?.pts ?? (fel === 'tr' ? cal?.et.flatMap(e => e.path.pts) : null) ?? null;
      if (pts && !mutat) { const a = pts[0], b = pts[pts.length - 1]; harta.incadreaza(pts, { bearing: dist(a, b) > 40 ? (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI : 0, pitch: 46, max: 17.2, loc: 92 }); }
    }
    if (ec.e === 'mers') { harta.arataRaza(raza, false); const m = mers.current, c = m?.cal; if (m) harta.puneAce([...(ec.x.id[0] === 'f' ? [] : [{ x: { ...ec.x, loc: undefined, pts: [c ? c.et[c.et.length - 1].path.pts.at(-1)! : m.path.pts[m.path.pts.length - 1]] }, mare: true }]), ...(c ? c.linii.map(e => statiePeHarta(e)) : [])]); }
    if (ec.e === 'ajuns') { harta.puneRuta(null); harta.aproapeDe(ec.x.loc ?? ec.x.pts[0], ec.x.mare && ec.x.mare > 95 ? 16 : 17); }
    harta.jos(ec.e === 'mers'); vazut.current = ec.e;
  }, [ec, ver, raza, cat, tab, mutat, hp, tp, sus, plat, fel, cal, gata, bus]);
  useEffect(() => { harta.onPin = x => { if (['mers', 'alege', 'pin', 'start'].includes(R.current.ec.e)) return; const y = x.id[0] === 'l' ? baza.locuri[+x.id.slice(1)] : x.id[0] === 's' ? baza.statii[+x.id.slice(1)] : x.id[0] === 'v' ? baza.repere.find(v => v.id === x.id)! : x; if (R.current.ec.e === 'loc') return; mergi({ e: 'loc', x: y }); };
    harta.onSalvat = id => { const { deschide, salvate } = salvate2.current, s = salvate.find(q => q.id === id); if (s && ['acasa', 'lista'].includes(R.current.ec.e)) deschide(s); };
    harta.onLung = p => { const e = R.current.ec.e; if (!['acasa', 'lista', 'loc'].includes(e) || !baza.inZona(toLL(p))) return; navigator.vibrate?.(12); const s = baza.strada(p); mergi({ e: 'loc', x: baza.punct('p' + Math.round(p[0]) + '.' + Math.round(p[1]), p, 'Punctul ales', s ? 'Lângă ' + s : 'Pe hartă') }, e === 'loc'); }; }, []);

  const alegeSub = (id: string) => { setTab(''); mergi({ e: 'lista', sub: id }); };
  const alegeCat = (c: Cat) => (c.subs.length === 1 ? alegeSub(c.subs[0].id) : setCat(cat === c.id ? null : c.id));

  const comenzi = (recentrare: (() => void) | null, clasa = '') => <><Sursa stil={stil} /><div class={'ctl ' + clasa}>
    {recentrare && <button class="unu" onClick={recentrare} aria-label="Înapoi la mine"><Ico n="gps-fix" s={24} c="var(--alb)" /></button>}
    <div><button onClick={() => { const p = !plat; harta.vedere(p); setPlat(p); mem.set('plat', p ? '1' : '0'); }} aria-label={plat ? 'Vezi harta în 3D' : 'Vezi harta de sus'}>{plat ? '3D' : '2D'}</button><button onClick={() => setStraturi(true)} aria-label="Alege harta"><Ico n="stack" s={24} /></button>{!DEMO && <button ref={acRef} class={bus ? 'on' : ''} aria-pressed={bus} onClick={comutaBusola} aria-label="Întoarce harta după telefon"><Ac on={bus} /></button>}</div></div></>;
  const laMine = () => { setMutat(false); if (bus) rotDe.current = performance.now() + 750; if (poz?.sursa === 'gps') cuGps(); };

  // ================================================================ ecranele
  if (cauta) return <Cauta baza={baza} poz={poz} inchide={() => { setCauta(false); setAdaug(null); }} adaug={adaug?.fel ?? null} salvate={salvate} deschide={s => { setCauta(false); deschide(s); }} alege={x => { if (adaug) return potriveste(x.pts[0]); setCauta(false); baza.masoara(x); mergi({ e: 'loc', x }); }} cuGps={() => { if (adaug) return potriveste(poz!.p); setCauta(false); cuGps(); }} punct={() => { if (adaug) return potriveste(poz?.p ?? [0, 0]); setCauta(false); mergi({ e: 'alege' }); }} />;
  return <>
    <div class={'ceata' + (ec.e === 'mers' ? ' mica' : '')} />
    {ec.e === 'start' && <section class="pa" style={{ height: hp + 'px' }}><Sursa stil={stil} /><div class="cap"><h1>De unde pornești?</h1><p>Aproape îți arată ce ai în jur, în minute de mers.</p></div>
      <div class="st2">{!DEMO && <button class="go" onClick={cuGps} disabled={astept}>{astept ? 'Caut unde ești…' : 'Folosește locația mea'}</button>}<button class={DEMO ? 'go' : 'go alt'} onClick={() => mergi({ e: 'alege' })}>Alege un punct pe hartă</button></div>
      <small class="nota">{DEMO ? 'Pagină de probă: aici telefonul nu dă voie la GPS, așa că alegi tu punctul, iar mersul e simulat.' : 'Locația rămâne pe telefonul tău. Aplicația nu o trimite nicăieri.'}</small></section>}
    {ec.e === 'alege' && <><Buton onClick={inapoi} /><div class="tinta" style={{ top: tp + (h - tp - hp) / 2 + 'px' }}><img src={cale('sprite/pion.png')} alt="" /></div>
      <section class="pa" style={{ height: hp + 'px' }}><Sursa stil={stil} /><div class="cap"><p>Mută harta până când pionul stă unde vrei.</p></div><div class="cta"><button class="go" onClick={() => { const [a, b] = harta.centru(); if (!baza.inZona([a, b])) return setToast('Punctul e în afara zonei acoperite.'); manual(toM(a, b)); }}>Pornesc de aici</button></div></section></>}

    {ec.e === 'pin' && <><Buton onClick={inapoi} /><div class="tinta ac" style={{ top: tp + (h - tp - hp) / 2 + 'px' }}><Ico n="map-pin" s={58} /></div>
      <section class="pa" style={{ height: hp + 'px' }}><Sursa stil={stil} /><div class="cap"><p>Mută harta până când acul stă pe clădirea potrivită.</p></div><div class="cta"><button class="go" onClick={pinGata}>Aici e</button></div></section></>}

    {ec.e === 'acasa' && poz && <><button class="se" onClick={() => setCauta(true)}><Lupa /><span>Caută un loc sau o adresă</span></button>
      <Panou {...{ trepte, niv, setNiv }}><Rigla w={w} val={raza} onVal={v => { setMutat(false); setRaza(v); }} />{!sus && comenzi(mutat ? laMine : null)}
        <div class="scr">{!deschis && niv > 0 && <Banda a={salvate} min={minSv} deschide={deschide} pleaca={pleaca} adauga={adauga} />}{(!deschis || !niv) && <h1>{raza === 1 ? 'La un minut de tine' : `La ${raza} minute de tine`}</h1>}
          {CATS.map(c => c === deschis
            ? <div class="op" style={{ background: OP[c.pin] ?? CUL[c.pin], color: c.pin === 'ma' ? '#12141C' : '#fff' }} key={c.id}><button class="oh" aria-expanded="true" onClick={() => setCat(null)}><Mini k={'c-' + c.id} s={52} /><b>{c.n}</b><Caret sus /></button>
              {c.subs.map(s => { const a = toate[s.id][0]; return <button class="su" onClick={() => alegeSub(s.id)} disabled={!a}><div><b>{s.n}</b><small>{!a ? 'Nimic în zonă' : c.id === 'tra' ? a.n : `${a.n}, ${minute(a.d)} min`}</small></div>{c.id === 'tra' ? a && <Min n={minute(a.d)} /> : <span>{cate(s.id)}</span>}</button>; })}</div>
            : <button class="ro" aria-expanded={c.subs.length > 1 ? 'false' : undefined} onClick={() => alegeCat(c)} key={c.id}><Mini k={'c-' + c.id} s={46} /><b>{c.n}</b><span>{c.subs.reduce((n, s) => n + cate(s.id), 0)}</span>{c.subs.length > 1 ? <Caret /> : <i class="ct" />}</button>)}
          <Subsol /></div></Panou></>}

    {ec.e === 'lista' && poz && <Lista {...{ ec, w, hp, raza, setRaza: v => { setMutat(false); setRaza(v); }, lista, inRaza, tab, setTab: t => { setMutat(false); setTab(t); }, inapoi, trepte, niv, setNiv, comenzi: sus ? null : comenzi(mutat ? laMine : null) }} alege={x => mergi({ e: 'loc', x })} />}

    {ec.e === 'loc' && poz && <><Buton onClick={inapoi} /><Panou {...{ trepte, niv, setNiv }} cls={'pel' + (ec.x.poza ? ' cup' : '') + (sus ? ' plin' : '')}>{!sus && comenzi(mutat ? laMine : null)}
      {minDrum !== null && !sus && <Rigla w={w} val={Math.min(minDrum, 240)} max={scaraMin(minDrum)} fix={durata(minDrum)} />}
      <div class="pl">{ec.x.poza && <Mini k={ec.x.poza} s={92} />}<h1>{salvatul(ec.x) && <Insigna s={salvatul(ec.x)!} m={30} />}{ec.x.n}{ec.x.mod === 'm' && <Linii x={ec.x} />}</h1><p>{ec.x.text ?? ([ec.x.fel === 'strada' ? 'Stradă' : ec.x.mod ? (ec.x.mod === 'm' ? 'Stație de metrou' : ec.x.mod === 'g' ? 'Gară' : `Stație de ${FEL[ec.x.mod].toLowerCase()}`) : FEL[ec.x.sub], ec.x.a].filter(Boolean).join(', ') || 'Loc')}</p>{ec.x.mod && ec.x.mod !== 'm' && ec.x.linii.length > 0 && <div class="lin"><Linii x={ec.x} /></div>}</div>
      {cuModuri && plan && <Feluri {...{ plan, fel, gata }} alege={alegeFel} />}
      <div class="scr cu">{plan && (ruta || fel === 'tr') ? <>{!cuModuri && ruta ? <div class="fa"><div><b>{minute(ruta.len)} min</b><small>pe jos</small></div><div><b>{metri(ruta.len)}</b><small>de mers</small></div><div><b>{ora(ruta.len / 80)}</b><small>ajungi</small></div></div>
          : minDrum !== null && <p class="rez"><b>Ajungi la {ora(minDrum)}</b>{fel === 'tr' ? cal && `mergi ${metri(cal.mers)} pe jos` : metri(ruta!.len)}</p>}
        {fel === 'tr' ? <Variante tr={plan.tr} i={F.i} setI={i => { setMutat(false); setAlg({ ...F, fel, i }); }} ales={F.ales} setAles={a => { setMutat(false); setAlg({ ...F, fel, ales: a, i: 0 }); }} gata={gata} /> : <Pasi pasi={pasi} />}
        {fel === 'auto' && <p class="mic">Minutele sunt pentru o zi obișnuită, nu știu cât trafic e acum. Semnele de pe stradă au întotdeauna prioritate.{(ruta as DrumAuto).rest > 60 ? ` De unde oprești mai ai cam ${metri((ruta as DrumAuto).rest)} pe jos.` : ''}</p>}
        {poz.sursa === 'gps' && minDrum !== null && <button class="leg" onClick={() => porneste(ec.x, true, fel, plan, cal)}><Ico n="play" s={20} c="var(--alb)" />Vezi drumul simulat</button>}
        {!DEMO && poz.sursa === 'manual' && <button class="leg" onClick={cuGps}><Ico n="gps-fix" s={20} c="var(--alb)" />Folosește locația mea</button>}
        <Alaturi baza={baza} x={ec.x} alege={x => mergi({ e: 'loc', x })} /></> : <p class="gol">Nu găsesc un drum până acolo.</p>}</div>
      <div class="cta">{plan && minDrum !== null && <button class="go" onClick={() => porneste(ec.x, poz.sursa !== 'gps', fel, plan, cal)}>{poz.sursa === 'gps' ? 'Pornește' : 'Simulează drumul'}</button>}<button class="pt" onClick={() => { const s = salvatul(ec.x); setFoaie(s ? { id: s.id, fel: s.fel, n: s.n, a: s.a, p: pozSv(s) } : { fel: 'alt', n: ec.x.fel === 'strada' ? '' : ec.x.n.slice(0, 24), a: ec.x.fel === 'loc' || ec.x.fel === 'statie' ? ec.x.a || ec.x.n : ec.x.id[0] === 'p' ? ec.x.text ?? '' : ec.x.n, p: ec.x.loc && !ec.x.pts.length ? ec.x.loc : ec.x.pts[0] }); }} aria-label={salvatul(ec.x) ? 'Modifică locul salvat' : 'Salvează locul'}><Ico n={salvatul(ec.x) ? 'pencil-simple' : 'star-bold'} /></button>{!DEMO && ec.x.tel && <a href={'tel:' + ec.x.tel} aria-label="Sună"><Ico n="phone" /></a>}{ec.x.web && <a href={ec.x.web} target="_blank" rel="noopener" aria-label="Site"><Ico n="globe-simple" /></a>}</div></Panou></>}

    {ec.e === 'mers' && nav && mers.current && <Mers {...{ nav, w, acc, simulat: ec.sim, m: mers.current, min: minRamase(nav), urcat, coborat: () => etapa(mers.current!.i + 1) }} comenzi={comenzi(urmaresc ? null : () => { setUrmaresc(true); }, 'nav')} stop={inapoi} />}

    {ec.e === 'ajuns' && <section class="pa rig" style={{ height: hp + 'px' }}><Drum w={w} total={ec.m} ramas={0}><Ico n={ICO[ec.fel]} s={22} /></Drum><Sursa stil={stil} />
      <div class="aj"><h1>Ai ajuns</h1><p><b>{ec.x.n}</b>{ec.x.mod && <Linii x={ec.x} max={8} />}</p>{ec.x.a && <p class="g">{ec.x.a}</p>}
        <div class="fa"><div><b>{metri(ec.m)}</b><small>{ec.fel === 'jos' ? 'de mers' : 'în total'}</small></div><div><b>{durata(ec.min)}</b><small>{ec.fel === 'jos' && ec.sim ? 'pe jos' : 'pe drum'}</small></div></div>
        {ec.rest > 60 && <p class="g">Mai ai cam {metri(ec.rest)} pe jos până la intrare.</p>}
        {ec.x.mod === 'm' && <p class="g">Caută intrarea în stație, e la câțiva pași.</p>}{ec.sim && <p class="g">A fost o simulare. Tu ești tot unde ai pornit.</p>}</div>
      <div class="cta"><button class="go" onClick={acasa}>Gata</button></div></section>}
    {straturi && <Straturi {...{ stil, plat }} inchide={() => setStraturi(false)} alege={s => { harta.tema(document.documentElement.classList.contains('noapte'), s); setStil(s); mem.set('stil', s); }} vedere={p => { harta.vedere(p); setPlat(p); mem.set('plat', p ? '1' : '0'); }} />}
    {foaie && <Nume f={foaie} are={f => salvate.some(s => s.fel === f && s.id !== foaie.id)} gata={foaieGata} inchide={() => setFoaie(null)} muta={() => { const f = foaie; setFoaie(null); mergi({ e: 'pin', fel: f.fel, id: f.id, p: f.p }); }} sterge={() => { const f = foaie; setFoaie(null); pune(salvate.filter(s => s.id !== f.id), `Am șters „${f.n}”.`); acasa(); }} />}
    {astept && ec.e !== 'start' && <div class="toast">Caut unde ești…</div>}
    {toast && <div class={'toast' + (ec.e === 'mers' ? ' jos' : '')} role="status" onClick={() => setToast('')}>{toast}</div>}
  </>;
}
const scaraMin = (m: number) => (m <= 20 ? 20 : m <= 40 ? 40 : m <= 60 ? 60 : m <= 120 ? 120 : 240);
/** stația în care urci, ca ac pe hartă */
const statiePeHarta = (e: EtLinie): Ace => ({ x: { id: 'h', fel: 'statie', n: e.de, sub: e.l.f, mod: e.l.f, tag: '', a: '', tel: '', web: '', pts: [e.path.pts[0]], linii: [], d: 0 }, mare: true, t: e.de });
const Buton = ({ onClick }: { onClick: () => void }) => <button class="bb" onClick={onClick} aria-label="Înapoi"><Inapoi /></button>;
const Sursa = ({ stil }: { stil: Stil }) => <div class={'osm' + (stil === 'satelit' || stil === 'noapte' ? ' pe' : stil === 'macheta' ? ' auto' : '')}>© OpenStreetMap, Overture{stil === 'satelit' ? ', Copernicus Sentinel 2026' : stil === 'geografie' ? ', Copernicus DEM' : ''}</div>;

const HARTI: [Stil, string, string][] = [
  ['macheta', 'Machetă', 'Orașul ca o machetă colorată. Noaptea se închide la culoare odată cu telefonul.'],
  ['clasica', 'Normală', 'Harta obișnuită: bulevarde galbene, parcuri verzi, nume de străzi.'],
  ['geografie', 'Geografie', 'Ca în atlas: culorile și liniile arată înălțimea terenului, cam între 55 și 97 m.'],
  ['satelit', 'Satelit', 'Imagine din 28 iunie 2026. E clară de la distanță, dar de aproape se vede neclar.'],
  ['noapte', 'Noapte', 'Hartă închisă la culoare, tot timpul.'],
];
function Straturi({ stil, plat, inchide, alege, vedere }: { stil: Stil; plat: boolean; inchide: () => void; alege: (s: Stil) => void; vedere: (plat: boolean) => void }) {
  return <><div class="voal" onClick={inchide} /><section class="pa str" role="dialog" aria-label="Alege harta"><div class="sh"><h1>Harta</h1><button onClick={inchide} aria-label="Închide"><Inchide /></button></div>
    <div class="hs">{HARTI.map(([id, n]) => <button key={id} aria-pressed={stil === id} class={stil === id ? 'on' : ''} onClick={() => alege(id)}><img src={cale(`stiluri/${id}.webp`)} alt="" width="104" height="78" /><b>{n}</b></button>)}</div>
    <p>{HARTI.find(x => x[0] === stil)![2]}</p>
    <div class="sg" role="group" aria-label="Cum privești harta"><button aria-pressed={plat} class={plat ? 'on' : ''} onClick={() => vedere(true)}>De sus (2D)</button><button aria-pressed={!plat} class={plat ? '' : 'on'} onClick={() => vedere(false)}>În perspectivă (3D)</button></div><Descarca /></section></>;
}

function Lista({ ec, w, raza, setRaza, lista, inRaza, tab, setTab, inapoi, alege, trepte, niv, setNiv, comenzi }: { ec: { sub: string }; w: number; hp: number; raza: number; setRaza: (v: number) => void; lista: Loc[]; inRaza: Loc[]; tab: string; setTab: (t: string) => void; inapoi: () => void; alege: (x: Loc) => void; trepte: [number, number, number]; niv: Niv; setNiv: (n: Niv) => void; comenzi: any }) {
  const s = subOf(ec.sub), c = catOf(ec.sub)!, hist = useMemo(() => lista.map(x => x.d / 80), [lista]);
  const rand = (x: Loc) => <button class={'li' + (x.poza ? ' v' : '')} onClick={() => alege(x)}>{x.poza ? <Mini k={x.poza} s={74} /> : <Min n={minute(x.d)} />}<div class="nm"><b>{x.n}</b>{x.mod ? x.linii.length ? <Linii x={x} max={x.mod === 'm' ? 5 : 6} /> : null : <small>{x.text || x.a || FEL[x.sub]}</small>}</div><div class="rr">{x.poza ? <Min n={minute(x.d)} /> : metri(x.d)}</div></button>;
  return <Panou {...{ trepte, niv, setNiv }} cls={niv === 2 ? 'plin' : ''}>{comenzi}{niv < 2 && <Rigla w={w} val={raza} onVal={setRaza} hist={hist} c={c.pin === 'tr' ? 'var(--alb)' : CUL[c.pin]} />}
    <div class="hd"><button onClick={inapoi} aria-label="Înapoi"><Inapoi /></button><h1>{s.n}</h1></div>
    {s.tabs && <div class="tb" role="tablist">{s.tabs.map(([k, n]) => <button role="tab" aria-selected={tab === k} class={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}</button>)}</div>}
    <div class="scr">{inRaza.slice(0, 80).map(rand)}
      {!inRaza.length && <p class="gol">{raza === 1 ? 'Nimic la un minut de mers.' : `Nimic la ${raza} minute de mers.`}</p>}
      {inRaza.length < (c.id === 'vaz' ? 60 : 6) && lista.length > inRaza.length && <><div class="dep">{inRaza.length ? 'Mai departe' : 'Cele mai apropiate'}</div>{lista.slice(inRaza.length, inRaza.length + (c.id === 'vaz' ? 60 : 6)).map(rand)}</>}
      {inRaza.length > 80 && <p class="gol">Primele 80 din {inRaza.length}. Micșorează minutele de pe riglă ca să alegi mai ușor.</p>}</div></Panou>;
}

function Alaturi({ baza, x, alege }: { baza: Baza; x: Loc; alege: (x: Loc) => void }) {
  const a = useMemo(() => (x.fel === 'loc' ? baza.aproape(x) : []), [x]); if (!a.length) return null;
  return <div class="ac"><small>La aceeași adresă</small>{a.map(y => { const c = catOf(y.sub)!; return <button onClick={() => alege(y)}><Mini k={'c-' + c.id} s={34} /><b>{y.n}</b></button>; })}</div>;
}

function Mers({ nav, w, acc, simulat, m, min, comenzi, stop, urcat, coborat }: { nav: Stare; w: number; acc: number; simulat: boolean; m: Mersul; min: number; comenzi: any; stop: () => void; urcat: () => void; coborat: () => void }) {
  const pasi = m.u.pasi, e = m.cal?.et[m.i], lin = e?.fel === 'linie' ? e : null, mic = (t: string) => t.charAt(0).toLowerCase() + t.slice(1); let sus: any, act: any = null, nota = '';
  if (lin && m.faza === 'astept') {
    sus = <div class="dir" role="status" style={{ background: culLinie(lin.l), color: lin.l.n === 'M1' ? '#12141C' : '#fff' }}><Ico n={ICOV[lin.l.f]} s={28} /><b>{lin.l.n}</b><p class="doi"><span>Spre {lin.spre}</span><small>{lin.interval < 45 ? `trece cam la ${Math.max(2, Math.round(lin.interval))} min` : 'trece rar'}{lin.alte.length > 0 && `, merge și ${lin.alte.map(l => l.n).join(', ')}`}</small></p></div>;
    act = <button class="act" onClick={urcat}>Am urcat</button>; nota = `Așteaptă ${VEH[lin.l.f]} aici`;
  } else if (lin) {
    const n = lin.at.length - 1, k = Math.min(n - 1, lin.at.filter((a, i) => i > 0 && a <= nav.along + 25).length), r = n - k;
    sus = <div class="dir" role="status" style={{ background: culLinie(lin.l), color: lin.l.n === 'M1' ? '#12141C' : '#fff' }}><Ico n={ICOV[lin.l.f]} s={28} /><b>{r === 1 ? 'Acum' : statii(r)}</b><p class="doi"><small>{r === 1 ? 'coboară la' : 'cobori la'}</small><span>{lin.la}</span></p></div>;
    act = <button class="act" onClick={coborat}>Am coborât</button>; if (r > 1) nota = `Urmează ${lin.st[k + 1]}`;
  } else {
    const p = nav.pas, urm = pasi[pasi.indexOf(p) + 1], curent = [...pasi].reverse().find(q => q.at <= nav.along + 3), sos = p.dir === 'sosire', catre = e && m.i < m.cal!.et.length - 1 ? `stația ${(e as { spre: string }).spre}` : m.x.n;
    const text = sos ? `Până la ${catre}` : p.text, sub = sos ? (curent?.street && !m.auto ? mic(curent.text.replace(/^(La stânga|La dreapta|Ușor la stânga|Ușor la dreapta|Continuă|Întoarce-te)/, 'Înainte')) : '') : urm && urm.dir !== 'sosire' && p.len < (m.auto ? 160 : 60) ? 'apoi ' + mic(urm.text) : '';
    sus = <div class="dir" role="status"><Sageata dir={sos ? 'inainte' : p.dir} s={28} /><b>{metri(Math.max(5, nav.panaLa))}</b><p class={sub ? 'doi' : ''}><span>{text}</span>{sub && <small>{sub}</small>}</p></div>;
    if (m.cal && m.i < m.cal.et.length - 1 && nav.ramas < 160 && !simulat) act = <button class="act" onClick={coborat}>Sunt în stație</button>;
  }
  const metrou = lin?.l.f === 'm' && m.faza === 'in' && !simulat;
  return <>{sus}<section class="pa rig mers"><Drum w={w} total={m.path.len} ramas={nav.ramas}><Ico n={lin ? ICOV[lin.l.f] : ICO[m.auto ? 'auto' : 'jos']} s={18} /></Drum>
      {act}{!act && simulat && <div class="chip">Simulare, de {Simulare.ORI} ori mai repede</div>}{nota ? <div class="chip sus">{nota}{metrou && ', după orar'}</div> : !simulat && !metrou && acc > 35 && <div class={'chip' + (act ? ' sus' : '')}>GPS slab, ±{Math.round(acc)} m</div>}{comenzi}
      <div class="ft"><b>{metri(nav.ramas)}</b><b>{durata(min)}</b><b>{ora(min)}</b><button onClick={stop} aria-label="Oprește navigarea"><Inchide /></button></div></section></>;
}

function Cauta({ baza, poz, adaug, salvate, deschide, inchide, alege, cuGps, punct }: { baza: Baza; poz: Poz | null; adaug: FelSalvat | null; salvate: Salvat[]; deschide: (s: Salvat) => void; inchide: () => void; alege: (x: Loc) => void; cuGps: () => void; punct: () => void }) {
  const [q, setQ] = useState(''), r = useMemo(() => (q.trim().length > 1 ? baza.cauta(q) : []), [q]), i = useRef<HTMLInputElement>(null);
  const ale = adaug ? [] : salvate.filter(s => q.trim().length > 1 && plain(s.n + ' ' + s.a).includes(plain(q)));
  useEffect(() => { i.current?.focus(); }, []);
  return <section class="cauta"><div class="ci"><button onClick={inchide} aria-label="Înapoi"><Inapoi /></button><input ref={i} type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" placeholder={adaug === 'acasa' ? 'Adresa de acasă' : adaug === 'serviciu' ? 'Adresa de la serviciu' : adaug ? 'Adresa sau numele locului' : 'Caută un loc sau o adresă'} value={q} onInput={e => setQ(e.currentTarget.value)} /></div>
    <div class="scr">{q.trim().length < 2 ? <>{!DEMO && (!adaug || poz) && <button class="ro" onClick={cuGps}><Ico n="gps-fix" s={25} c="var(--alb)" /><b>{adaug ? 'Locul în care sunt acum' : 'Locația mea'}</b></button>}<button class="ro" onClick={punct}><Ico n="map-pin" s={25} c="var(--alb)" /><b>{adaug ? 'Aleg pe hartă' : 'Alege un punct pe hartă'}</b></button><p class="gol">Scrie și numărul, de exemplu „Popa Nan 45”.</p></>
      : r.length || ale.length ? <>{ale.map(s => <button class="li c" onClick={() => deschide(s)}><Insigna s={s} m={36} /><div class="nm"><b>{s.n}</b><small>{s.a || 'Loc salvat'}</small></div><div class="rr" /></button>)}{r.map(x => { const c = catOf(x.sub); return <button class="li c" onClick={() => alege(x)}>{x.poza ? <Mini k={x.poza} s={44} /> : c ? <Mini k={'c-' + c.id} s={40} /> : <Ico n={x.fel === 'strada' && x.id[0] !== 'a' ? 'road-horizon' : 'map-pin'} s={24} c="var(--gri)" />}<div class="nm"><b>{x.n}</b>{x.mod ? <span class="lns"><small>{FEL[x.mod]}</small><Linii x={x} max={5} /></span> : <small>{x.text || x.a || (x.fel === 'strada' ? 'Stradă' : FEL[x.sub] ?? '')}</small>}</div><div class="rr">{poz && isFinite(x.d) ? (minute(x.d) > 45 ? metri(x.d) : `${minute(x.d)} min`) : ''}</div></button>; })}</>
        : <p class="gol">Nu găsesc „{q}” în București. Încearcă doar numele străzii{adaug ? ' sau alege pe hartă' : ''}.</p>}</div></section>;
}

/** toată harta în telefon, pentru când nu ai internet */
function Descarca() {
  const [st, setSt] = useState<number | 'da' | 'nu' | null>(null), stop = useRef(false), tot = () => [...[...Harta.placi].map(k => url(`harta/${k}.gz`)), ...Harta.fund.map(f => url('fundal/' + f))];
  const poate = 'caches' in window && !!navigator.serviceWorker?.controller;
  useEffect(() => { if (poate) caches.open('aproape-harta').then(c => c.keys()).then(k => { if (k.length >= tot().length) setSt('da'); }).catch(() => {}); return () => { stop.current = true; }; }, []);
  if (!poate) return null;
  const ia = async () => {
    const c = await caches.open('aproape-harta'), am = new Set((await c.keys()).map(r => r.url)), lista = tot().filter(u => !am.has(u)); let n = 0, rau = 0; setSt(0); navigator.storage?.persist?.().catch(() => {});
    const unu = async () => { while (lista.length && !stop.current && rau < 4) { const u = lista.pop()!; try { const r = await fetch(u); if (!r.ok) throw 0; await c.put(u, r); } catch { rau++; } n++; setSt(Math.min(99, Math.round((n / (n + lista.length)) * 100))); } };
    await Promise.all([1, 2, 3, 4, 5].map(unu)); if (!stop.current) setSt(rau ? 'nu' : 'da');
  };
  return <button class="desc" disabled={typeof st === 'number' || st === 'da'} onClick={ia}><Ico n={st === 'da' ? 'check-circle' : 'download-simple'} s={22} c="var(--alb)" /><span><b>{st === 'da' ? 'Tot orașul e în telefon' : typeof st === 'number' ? `Descarc orașul, ${st}%` : 'Descarcă tot orașul'}</b><small>{st === 'da' ? 'Harta merge și fără internet.' : st === 'nu' ? 'Nu a mers până la capăt. Apasă din nou.' : `Merge și fără internet. Cam ${Harta.mb}\u00a0MB.`}</small></span></button>;
}

const ios = !DEMO && /iPhone|iPad/.test(navigator.userAgent) && !(navigator as any).standalone;
const Subsol = () => <div class="sub">{ios && <p><b>Ca o aplicație:</b> în Safari apasă Partajează, apoi „Adaugă pe ecranul principal”.</p>}<p>Harta și locurile: © contribuitorii OpenStreetMap, Overture Maps Foundation. Unele înălțimi de clădiri sunt estimate. Mersul pe jos e calculat la 4,8 km/h.</p><p>Liniile de transport: orarul oficial TPBI (STB, Metrorex și operatorii din Ilfov), versiunea din mai 2026.</p><p>Harta din satelit: conține date Copernicus Sentinel modificate, 2026. Relieful: realizat cu Copernicus WorldDEM-30 © DLR e.V. 2010-2014 și © Airbus Defence and Space GmbH 2014-2018, oferit prin COPERNICUS de Uniunea Europeană și ESA; toate drepturile rezervate.</p></div>;
