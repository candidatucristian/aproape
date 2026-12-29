import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { CATS, DEMO, FEL, catOf, subOf, type Baza, type Cat, type Loc } from './date';
import { dist, minute, toLL, toM, type P, type Path } from './graf';
import { Urmarire, indicatii, metri, punct, type Pas, type Stare } from './ghid';
import { LINII, type Ace, type Harta } from './harta';
import { mem } from './mem';
import { Panou, type Niv } from './panou';
import type { Stil } from './stiluri';
import { Caret, Ico, Inapoi, Inchide, Lupa, Mini, Sageata } from './icoane';
import { Gps, Simulare, Treaz, type Citire, type EroareGps } from './loc';
import { Drum, Rigla } from './rigla';

type Ecran = { e: 'start' } | { e: 'alege' } | { e: 'acasa' } | { e: 'lista'; sub: string } | { e: 'loc'; x: Loc } | { e: 'mers'; x: Loc; sim: boolean } | { e: 'ajuns'; x: Loc; m: number; min: number; sim: boolean };
interface Poz { p: P; acc: number; sursa: 'gps' | 'manual'; strada: string }
const ora = (peste = 0) => new Date(Date.now() + peste * 60000).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
const CUL: Record<string, string> = { re: 'var(--rosu)', ma: 'var(--ambra)', tr: 'var(--alb)', fa: 'var(--verde)', vz: 'var(--pruna)', al: 'var(--gri)' };
const MSG: Record<EroareGps, string> = {
  refuzat: /iPhone|iPad/.test(navigator.userAgent) ? 'Nu am voie să folosesc locația. O pornești din Configurări, Aplicații, Safari, Localizare. Până atunci alege un punct pe hartă.' : 'Nu am voie să folosesc locația. O pornești din setările browserului. Până atunci alege un punct pe hartă.',
  indisponibil: 'Nu găsesc semnal GPS. Încearcă afară, sub cerul liber, sau alege un punct pe hartă.',
  lipsa: 'Browserul acesta nu dă acces la locație. Alege un punct pe hartă.',
};

const OP: Record<string, string> = { tr: 'var(--op)', re: 'var(--opr)', vz: '#8E2A5D' };
const Min = ({ n, mic }: { n: number; mic?: boolean }) => <span class={'mi' + (mic ? ' s' : '')}><b>{n}</b>min</span>;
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
  const mers = useRef<{ u: Urmarire; path: Path; x: Loc; total: number; t0: number; sim: boolean; vis: number; bear: number; raw: P; off: number } | null>(null);
  const R = useRef({ poz, ec, urmaresc }); R.current = { poz, ec, urmaresc };

  useEffect(() => { const a = document.getElementById('app')!, o = new ResizeObserver(() => setDim({ w: a.clientWidth, h: a.clientHeight })); o.observe(a); return () => o.disconnect(); }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 5200); return () => clearTimeout(t); }, [toast]);

  // ---------------------------------------------------------------- înainte și înapoi, inclusiv cu gestul din browser
  const stRef = useRef(st); stRef.current = st;
  const mergi = useCallback((e: Ecran, inloc = false) => { const s = inloc ? [...stRef.current.slice(0, -1), e] : [...stRef.current, e]; stRef.current = s; setSt(s); setNiv(1); setMutat(false); if (!DEMO) inloc ? history.replaceState({ n: s.length }, '') : history.pushState({ n: s.length }, ''); }, []);
  const lui = (n: number) => { setCauta(false); setStraturi(false); if (R.current.ec.e === 'mers') opreste(); if (n > 0 && n < stRef.current.length) { stRef.current = stRef.current.slice(0, n); setSt(stRef.current); setNiv(1); setMutat(false); } };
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
      setAstept(false); gps.current.stop(); setToast('Ești în afara zonei. Prima versiune acoperă doar centrul Bucureștiului. Alege un punct pe hartă ca s-o încerci.');
      if (!poz) mergi({ e: 'start' }, true); return;
    }
    setAstept(false);
    if (!poz || poz.sursa !== 'gps' || dist(poz.p, p) > 25 || c.acc < poz.acc * .5) { if (!aseaza(p, c.acc, 'gps')) return setToast('Nu găsesc nicio stradă lângă tine.'); if (R.current.ec.e === 'start') acasa(); }
  }, []);
  const eroare = useCallback((e: EroareGps) => { setAstept(false); if (R.current.ec.e === 'mers') { setToast('Am pierdut semnalul GPS. Îl caut în continuare.'); return; } setToast(MSG[e]); if (!R.current.poz) mergi({ e: 'start' }, true); }, []);
  const cuGps = useCallback(() => { mem.set('mod', 'gps'); setAstept(true); gps.current.start(citire, eroare); }, []);
  const manual = useCallback((p: P) => { if (!aseaza(p, 0, 'manual')) return setToast('Aici nu e nicio stradă. Mută puțin harta.'); gps.current.stop(); mem.set('mod', 'manual'); mem.set('punct', p.join()); acasa(); }, []);
  useEffect(() => {
    const m = DEMO ? '' : mem.get('mod'), q = mem.get('punct')?.split(',').map(Number);
    if (m === 'gps') { cuGps(); } else if (m === 'manual' && q?.length === 2 && q.every(isFinite) && aseaza(q as P, 0, 'manual')) acasa();
    harta.onMuta = () => { setMutat(true); setUrmaresc(false); };
    return () => { gps.current.stop(); sim.current.stop(); };
  }, []);

  // ---------------------------------------------------------------- navigarea
  const ruta = useMemo(() => (ec.e === 'loc' && poz ? baza.traseu(ec.x) : null), [ec, ver]);
  const pasi = useMemo(() => (ruta && ec.e === 'loc' ? indicatii(ruta, baza.strazi, `Ai ajuns la ${ec.x.n}`) : []), [ruta]);
  function porneste(x: Loc, simulat: boolean) {
    const path = baza.traseu(x); if (!path) return setToast('Nu găsesc un drum pe jos până acolo.');
    const u = new Urmarire(path, indicatii(path, baza.strazi, `Ai ajuns la ${x.n}`));
    mers.current = { u, path, x, total: path.len, t0: Date.now(), sim: simulat, vis: 0, bear: u.curs(), raw: path.pts[0], off: 0 };
    setNav(u.update(path.pts[0], 5)); setUrmaresc(true); harta.zn = 17.4; setAcc(0); mergi({ e: 'mers', x, sim: simulat }); treaz.current.start();
    R.current.ec = { e: 'mers', x, sim: simulat };
    if (simulat) sim.current.start(path, c => pasMers(toM(c.lon, c.lat), c.acc));
  }
  function pasMers(p: P, a: number) {
    const m = mers.current; if (!m) return; const s = m.u.update(p, a); setAcc(a); m.raw = p; m.off = s.off;
    if (s.ajuns) { const e: Ecran = { e: 'ajuns', x: m.x, m: m.total, min: Math.max(1, Math.round((Date.now() - m.t0) / 60000)), sim: m.sim }; opreste(); if (!m.sim) aseaza(p, a, 'gps'); mergi(e, true); return; }
    if (s.pierdut && !m.sim) {
      if (aseaza(p, a, 'gps')) { const path = baza.traseu(m.x); if (path) { m.path = path; m.u = new Urmarire(path, indicatii(path, baza.strazi, `Ai ajuns la ${m.x.n}`)); m.vis = 0; m.total = Math.max(path.len, 1); setNav(m.u.update(p, a)); setToast('Ai luat-o pe altă stradă. Am refăcut traseul.'); return; } }
    }
    setNav(s);
  }
  function opreste() { mers.current = null; sim.current.stop(); treaz.current.stop(); }
  useEffect(() => {
    if (ec.e !== 'mers') return; let id = 0, last = performance.now(), draw = 0;
    const f = (t: number) => {
      id = requestAnimationFrame(f); const m = mers.current, dt = t - last; if (!m || dt < 24) return; last = t;
      m.vis += (m.u.along - m.vis) * (1 - Math.exp(-dt / 480)); if (Math.abs(m.u.along - m.vis) > 90) m.vis = m.u.along;
      const c = m.u.curs(); let d = ((c - m.bear + 540) % 360) - 180; m.bear += d * (1 - Math.exp(-dt / 700));
      const q = m.off > 22 ? m.raw : punct(m.path, m.vis); harta.tuEsti(q);
      if (R.current.urmaresc) harta.urmareste(punct(m.path, Math.min(m.path.len, m.vis + 12)), m.bear, dt);
      if (t - draw > 220) { draw = t; harta.puneRuta(m.path, m.vis); }
    };
    id = requestAnimationFrame(f); return () => cancelAnimationFrame(id);
  }, [ec.e]);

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
    : ec.e === 'lista' ? [102 + sb, Math.round(h * .54), h - 70 - safe] : ec.e === 'loc' ? [202 + sb, Math.round(Math.max(h * .52, 392)), h - 78 - safe] : [0, 0, 0], [ec.e, h, !!deschis, safe, sb]);
  const hp = trepte[1] ? trepte[niv] : ec.e === 'start' ? (DEMO ? 262 : 330) : ec.e === 'alege' ? 150 : ec.e === 'mers' ? 70 + sb : ec.e === 'ajuns' ? Math.round(Math.max(h * .52, 380)) : 0, sus = trepte[1] > 0 && niv === 2;
  const tp = ec.e === 'mers' ? 84 + safe : ec.e === 'acasa' ? 100 + safe : 54 + safe;
  const vazut = useRef('');
  useEffect(() => {
    if (sus) return; harta.padding(tp, hp, ec.e === 'lista' || ec.e === 'loc' ? 50 : 0);
    if (ec.e === 'start') { harta.puneAce([]); harta.puneRuta(null); harta.liniiMetrou(null); harta.map.jumpTo({ center: toLL([-60, 60]), zoom: 14.3, pitch: 50, bearing: -18, padding: { top: 0, bottom: hp, left: 0, right: 0 } }); return; }
    if (ec.e === 'alege') { harta.puneAce([]); harta.ascundeTu(true); harta.arataRaza(raza, false); harta.map.easeTo({ zoom: 15.4, pitch: 0, bearing: 0, padding: { top: tp, bottom: hp, left: 0, right: 0 }, duration: 500 }); return; }
    if (!poz) return; harta.ascundeTu(false); harta.tuEsti(poz.p, ec.e === 'acasa' ? poz.strada : '');
    harta.liniiMetrou(ec.e === 'lista' && ec.sub === 'm' ? tab : null);
    if (ec.e === 'acasa') {
      harta.puneRuta(null); harta.arataRaza(raza);
      const a: Ace[] = !deschis ? [] : deschis.subs.flatMap(s => toate[s.id].filter(x => minute(x.d) <= raza).slice(0, 160)).map(x => ({ x, mare: x.mod === 'm' }));
      harta.puneAce(a); if (!mutat) harta.laRaza(poz.p, raza, vazut.current === 'acasa' ? 260 : 700);
    }
    if (ec.e === 'lista') {
      harta.puneRuta(null); harta.arataRaza(raza);
      const top = inRaza.slice(0, 7), vezi = top.length ? top : lista.slice(0, 1), rest = vezi[0]?.poza ? [] : inRaza.slice(7, 160);
      harta.puneAce([...vezi.map(x => ({ x, mare: true, t: x.n })), ...rest.map(x => ({ x, mare: x.mod === 'm', t: x.mod === 'm' ? x.n : undefined }))]);
      if (!mutat && vezi.length) harta.incadreaza([poz.p, ...vezi.map(x => x.loc ?? x.pts[0])], { pitch: ec.sub === 'm' ? 30 : 42, max: 16.2, ms: 500 });
    }
    if (ec.e === 'loc') {
      harta.arataRaza(raza, false); harta.puneAce([{ x: { ...ec.x, loc: undefined, pts: [ruta ? ruta.pts[ruta.pts.length - 1] : ec.x.pts[0]] }, mare: true, t: ec.x.n }]); harta.puneRuta(ruta);
      if (ruta && !mutat) { const a = ruta.pts[0], b = ruta.pts[ruta.pts.length - 1]; harta.incadreaza(ruta.pts, { bearing: dist(a, b) > 40 ? (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI : 0, pitch: 46, max: 17.2 }); }
    }
    if (ec.e === 'mers') { harta.arataRaza(raza, false); const m = mers.current; if (m) harta.puneAce([{ x: { ...ec.x, loc: undefined, pts: [m.path.pts[m.path.pts.length - 1]] }, mare: true }]); }
    if (ec.e === 'ajuns') { harta.puneRuta(null); harta.aproapeDe(ec.x.loc ?? ec.x.pts[0], ec.x.mare && ec.x.mare > 95 ? 16 : 17); }
    harta.jos(ec.e === 'mers'); vazut.current = ec.e;
  }, [ec, ver, raza, cat, tab, mutat, hp, tp, sus, plat]);
  useEffect(() => { harta.onPin = x => { if (R.current.ec.e === 'mers' || R.current.ec.e === 'alege') return; const y = x.id[0] === 'l' ? baza.locuri[+x.id.slice(1)] : x.id[0] === 's' ? baza.statii[+x.id.slice(1)] : x.id[0] === 'v' ? baza.repere.find(v => v.id === x.id)! : x; if (R.current.ec.e === 'loc') return; mergi({ e: 'loc', x: y }); }; }, []);

  const alegeSub = (id: string) => { setTab(''); mergi({ e: 'lista', sub: id }); };
  const alegeCat = (c: Cat) => (c.subs.length === 1 ? alegeSub(c.subs[0].id) : setCat(cat === c.id ? null : c.id));

  const comenzi = (recentrare: (() => void) | null, clasa = '') => <><Sursa stil={stil} /><div class={'ctl ' + clasa}>
    {recentrare && <button class="unu" onClick={recentrare} aria-label="Înapoi la mine"><Ico n="gps-fix" s={24} c="var(--alb)" /></button>}
    <div><button onClick={() => { const p = !plat; harta.vedere(p); setPlat(p); mem.set('plat', p ? '1' : '0'); }} aria-label={plat ? 'Vezi harta în 3D' : 'Vezi harta de sus'}>{plat ? '3D' : '2D'}</button><button onClick={() => setStraturi(true)} aria-label="Alege harta"><Ico n="stack" s={24} /></button></div></div></>;
  const laMine = () => { setMutat(false); if (poz?.sursa === 'gps') cuGps(); };

  // ================================================================ ecranele
  if (cauta) return <Cauta baza={baza} poz={poz} inchide={() => setCauta(false)} alege={x => { setCauta(false); baza.masoara(x); mergi({ e: 'loc', x }); }} cuGps={() => { setCauta(false); cuGps(); }} punct={() => { setCauta(false); mergi({ e: 'alege' }); }} />;
  return <>
    <div class={'ceata' + (ec.e === 'mers' ? ' mica' : '')} />
    {ec.e === 'start' && <section class="pa" style={{ height: hp + 'px' }}><Sursa stil={stil} /><div class="cap"><h1>De unde pornești?</h1><p>Aproape îți arată ce ai în jur, în minute de mers.</p></div>
      <div class="st2">{!DEMO && <button class="go" onClick={cuGps} disabled={astept}>{astept ? 'Caut unde ești…' : 'Folosește locația mea'}</button>}<button class={DEMO ? 'go' : 'go alt'} onClick={() => mergi({ e: 'alege' })}>Alege un punct pe hartă</button></div>
      <small class="nota">{DEMO ? 'Pagină de probă: aici telefonul nu dă voie la GPS, așa că alegi tu punctul, iar mersul e simulat.' : 'Locația rămâne pe telefonul tău. Aplicația nu o trimite nicăieri.'}</small></section>}
    {ec.e === 'alege' && <><Buton onClick={inapoi} /><div class="tinta" style={{ top: tp + (h - tp - hp) / 2 + 'px' }}><img src={import.meta.env.BASE_URL + 'sprite/pion.png'} alt="" /></div>
      <section class="pa" style={{ height: hp + 'px' }}><Sursa stil={stil} /><div class="cap"><p>Mută harta până când pionul stă unde vrei.</p></div><div class="cta"><button class="go" onClick={() => { const [a, b] = harta.centru(); if (!baza.inZona([a, b])) return setToast('Punctul e în afara zonei acoperite.'); manual(toM(a, b)); }}>Pornesc de aici</button></div></section></>}

    {ec.e === 'acasa' && poz && <><button class="se" onClick={() => setCauta(true)}><Lupa /><span>Caută un loc sau o stradă</span></button>
      <Panou {...{ trepte, niv, setNiv }}><Rigla w={w} val={raza} onVal={v => { setMutat(false); setRaza(v); }} />{!sus && comenzi(mutat ? laMine : null)}
        <div class="scr">{(!deschis || !niv) && <h1>{raza === 1 ? 'La un minut de tine' : `La ${raza} minute de tine`}</h1>}
          {CATS.map(c => c === deschis
            ? <div class="op" style={{ background: OP[c.pin] ?? CUL[c.pin], color: c.pin === 'ma' ? '#12141C' : '#fff' }} key={c.id}><button class="oh" aria-expanded="true" onClick={() => setCat(null)}><Mini k={'c-' + c.id} s={52} /><b>{c.n}</b><Caret sus /></button>
              {c.subs.map(s => { const a = toate[s.id][0]; return <button class="su" onClick={() => alegeSub(s.id)} disabled={!a}><div><b>{s.n}</b><small>{!a ? 'Nimic în zona acoperită' : c.id === 'tra' ? a.n : `${a.n}, ${minute(a.d)} min`}</small></div>{c.id === 'tra' ? a && <Min n={minute(a.d)} /> : <span>{cate(s.id)}</span>}</button>; })}</div>
            : <button class="ro" aria-expanded={c.subs.length > 1 ? 'false' : undefined} onClick={() => alegeCat(c)} key={c.id}><Mini k={'c-' + c.id} s={46} /><b>{c.n}</b><span>{c.subs.reduce((n, s) => n + cate(s.id), 0)}</span>{c.subs.length > 1 ? <Caret /> : <i class="ct" />}</button>)}
          <Subsol /></div></Panou></>}

    {ec.e === 'lista' && poz && <Lista {...{ ec, w, hp, raza, setRaza: v => { setMutat(false); setRaza(v); }, lista, inRaza, tab, setTab: t => { setMutat(false); setTab(t); }, inapoi, trepte, niv, setNiv, comenzi: sus ? null : comenzi(mutat ? laMine : null) }} alege={x => mergi({ e: 'loc', x })} />}

    {ec.e === 'loc' && poz && <><Buton onClick={inapoi} /><Panou {...{ trepte, niv, setNiv }} cls={'pel' + (ec.x.poza ? ' cup' : '') + (sus ? ' plin' : '')}>{!sus && comenzi(mutat ? laMine : null)}
      {ruta && !sus && <Rigla w={w} val={Math.min(ruta.len / 80, 120)} max={scaraMin(ruta.len / 80)} fix={`${minute(ruta.len)} min`} />}
      <div class="pl">{ec.x.poza && <Mini k={ec.x.poza} s={92} />}<h1>{ec.x.n}{ec.x.mod === 'm' && <Linii x={ec.x} />}</h1><p>{ec.x.text ?? ([ec.x.fel === 'strada' ? 'Stradă' : ec.x.mod ? (ec.x.mod === 'm' ? 'Stație de metrou' : ec.x.mod === 'g' ? 'Gară' : `Stație de ${FEL[ec.x.mod].toLowerCase()}`) : FEL[ec.x.sub], ec.x.a].filter(Boolean).join(', ') || 'Loc')}</p>{ec.x.mod && ec.x.mod !== 'm' && ec.x.linii.length > 0 && <div class="lin"><Linii x={ec.x} /></div>}</div>
      <div class="scr cu">{ruta ? <><div class="fa"><div><b>{minute(ruta.len)} min</b><small>pe jos</small></div><div><b>{metri(ruta.len)}</b><small>de mers</small></div><div><b>{ora(ruta.len / 80)}</b><small>ajungi</small></div></div>
        <ol class="sts">{pasi.slice(0, -1).map(p => <li><Sageata dir={p.dir} s={20} /><span>{p.text}</span><b>{metri(Math.max(5, p.len))}</b></li>)}</ol>
        {poz.sursa === 'gps' && <button class="leg" onClick={() => porneste(ec.x, true)}><Ico n="play" s={20} c="var(--alb)" />Vezi drumul simulat</button>}
        {!DEMO && poz.sursa === 'manual' && <button class="leg" onClick={cuGps}><Ico n="gps-fix" s={20} c="var(--alb)" />Folosește locația mea</button>}
        <Alaturi baza={baza} x={ec.x} alege={x => mergi({ e: 'loc', x })} /></> : <p class="gol">Nu găsesc un drum pe jos până acolo.</p>}</div>
      <div class="cta">{ruta && <button class="go" onClick={() => porneste(ec.x, poz.sursa !== 'gps')}>{poz.sursa === 'gps' ? 'Pornește' : 'Simulează drumul'}</button>}{!DEMO && ec.x.tel && <a href={'tel:' + ec.x.tel} aria-label="Sună"><Ico n="phone" /></a>}{ec.x.web && <a href={ec.x.web} target="_blank" rel="noopener" aria-label="Site"><Ico n="globe-simple" /></a>}</div></Panou></>}

    {ec.e === 'mers' && nav && mers.current && <Mers {...{ nav, w, acc, x: ec.x, simulat: ec.sim, total: mers.current.total, pasi: mers.current.u.pasi }} comenzi={comenzi(urmaresc ? null : () => { harta.zn = 17.4; setUrmaresc(true); }, 'nav')} stop={inapoi} />}

    {ec.e === 'ajuns' && <section class="pa rig" style={{ height: hp + 'px' }}><Drum w={w} total={ec.m} ramas={0}><Ico n="person-simple-walk" s={22} /></Drum><Sursa stil={stil} />
      <div class="aj"><h1>Ai ajuns</h1><p><b>{ec.x.n}</b>{ec.x.mod && <Linii x={ec.x} max={8} />}</p>{ec.x.a && <p class="g">{ec.x.a}</p>}
        <div class="fa"><div><b>{metri(ec.m)}</b><small>de mers</small></div><div><b>{ec.sim ? minute(ec.m) : ec.min} min</b><small>{ec.sim ? 'pe jos' : 'pe drum'}</small></div></div>
        {ec.x.mod === 'm' && <p class="g">Caută intrarea în stație, e la câțiva pași.</p>}{ec.sim && <p class="g">A fost o simulare. Tu ești tot unde ai pornit.</p>}</div>
      <div class="cta"><button class="go" onClick={acasa}>Gata</button></div></section>}
    {straturi && <Straturi {...{ stil, plat }} inchide={() => setStraturi(false)} alege={s => { harta.tema(document.documentElement.classList.contains('noapte'), s); setStil(s); mem.set('stil', s); }} vedere={p => { harta.vedere(p); setPlat(p); mem.set('plat', p ? '1' : '0'); }} />}
    {astept && ec.e !== 'start' && <div class="toast">Caut unde ești…</div>}
    {toast && <div class={'toast' + (ec.e === 'mers' ? ' jos' : '')} role="status" onClick={() => setToast('')}>{toast}</div>}
  </>;
}
const scaraMin = (m: number) => (m <= 20 ? 20 : m <= 40 ? 40 : m <= 60 ? 60 : 120);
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
    <div class="hs">{HARTI.map(([id, n]) => <button key={id} aria-pressed={stil === id} class={stil === id ? 'on' : ''} onClick={() => alege(id)}><img src={import.meta.env.BASE_URL + `stiluri/${id}.webp`} alt="" width="104" height="78" /><b>{n}</b></button>)}</div>
    <p>{HARTI.find(x => x[0] === stil)![2]}</p>
    <div class="sg" role="group" aria-label="Cum privești harta"><button aria-pressed={plat} class={plat ? 'on' : ''} onClick={() => vedere(true)}>De sus (2D)</button><button aria-pressed={!plat} class={plat ? '' : 'on'} onClick={() => vedere(false)}>În perspectivă (3D)</button></div></section></>;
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

function Mers({ nav, w, acc, x, simulat, total, pasi, comenzi, stop }: { nav: Stare; w: number; acc: number; x: Loc; simulat: boolean; total: number; pasi: Pas[]; comenzi: any; stop: () => void }) {
  const p = nav.pas, urm = pasi[pasi.indexOf(p) + 1], curent = [...pasi].reverse().find(q => q.at <= nav.along + 3);
  const sos = p.dir === 'sosire', mic = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
  const text = sos ? `Până la ${x.n}` : p.text, sub = sos ? (curent?.street ? mic(curent.text.replace(/^(La stânga|La dreapta|Ușor la stânga|Ușor la dreapta|Continuă|Întoarce-te)/, 'Înainte')) : '') : urm && urm.dir !== 'sosire' && p.len < 60 ? 'apoi ' + mic(urm.text) : '';
  return <><div class="dir" role="status"><Sageata dir={sos ? 'inainte' : p.dir} s={28} /><b>{metri(Math.max(5, nav.panaLa))}</b><p class={sub ? 'doi' : ''}><span>{text}</span>{sub && <small>{sub}</small>}</p></div>
    <section class="pa rig mers"><Drum w={w} total={total} ramas={nav.ramas}><Ico n="person-simple-walk" s={18} /></Drum>
      {simulat && <div class="chip">Simulare, de {Simulare.ORI} ori mai repede</div>}{!simulat && acc > 35 && <div class="chip">GPS slab, ±{Math.round(acc)} m</div>}{comenzi}
      <div class="ft"><b>{metri(nav.ramas)}</b><b>{minute(nav.ramas)} min</b><b>{ora(nav.ramas / 80)}</b><button onClick={stop} aria-label="Oprește navigarea"><Inchide /></button></div></section></>;
}

function Cauta({ baza, poz, inchide, alege, cuGps, punct }: { baza: Baza; poz: Poz | null; inchide: () => void; alege: (x: Loc) => void; cuGps: () => void; punct: () => void }) {
  const [q, setQ] = useState(''), r = useMemo(() => (q.trim().length > 1 ? baza.cauta(q) : []), [q]), i = useRef<HTMLInputElement>(null);
  useEffect(() => { i.current?.focus(); }, []);
  return <section class="cauta"><div class="ci"><button onClick={inchide} aria-label="Înapoi"><Inapoi /></button><input ref={i} type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" placeholder="Caută un loc sau o stradă" value={q} onInput={e => setQ(e.currentTarget.value)} /></div>
    <div class="scr">{q.trim().length < 2 ? <>{!DEMO && <button class="ro" onClick={cuGps}><Ico n="gps-fix" s={25} c="var(--alb)" /><b>Locația mea</b></button>}<button class="ro" onClick={punct}><Ico n="map-pin" s={25} c="var(--alb)" /><b>Alege un punct pe hartă</b></button></>
      : r.length ? r.map(x => { const c = catOf(x.sub); return <button class="li c" onClick={() => alege(x)}>{x.poza ? <Mini k={x.poza} s={44} /> : c ? <Mini k={'c-' + c.id} s={40} /> : <Ico n={x.fel === 'strada' ? 'road-horizon' : 'map-pin'} s={24} c="var(--gri)" />}<div class="nm"><b>{x.n}</b>{x.mod ? <span class="lns"><small>{FEL[x.mod]}</small><Linii x={x} max={5} /></span> : <small>{x.text || x.a || (x.fel === 'strada' ? 'Stradă' : FEL[x.sub] ?? '')}</small>}</div><div class="rr">{poz && isFinite(x.d) ? `${minute(x.d)} min` : ''}</div></button>; })
        : <p class="gol">Nu găsesc „{q}” în zona acoperită.</p>}</div></section>;
}

const ios = !DEMO && /iPhone|iPad/.test(navigator.userAgent) && !(navigator as any).standalone;
const Subsol = () => <div class="sub">{ios && <p><b>Ca o aplicație:</b> în Safari apasă Partajează, apoi „Adaugă pe ecranul principal”.</p>}<p>Harta și locurile: © contribuitorii OpenStreetMap, Overture Maps Foundation. Unele înălțimi de clădiri sunt estimate. Minutele sunt calculate la 4,8 km/h.</p><p>Harta din satelit: conține date Copernicus Sentinel modificate, 2026. Relieful: realizat cu Copernicus WorldDEM-30 © DLR e.V. 2010-2014 și © Airbus Defence and Space GmbH 2014-2018, oferit prin COPERNICUS de Uniunea Europeană și ESA; toate drepturile rezervate.</p></div>;
