"""Graful pentru mașină: sensuri unice, viraje interzise, viteze obișnuite.

  python tools/auto.py <folder cu *.parquet>          (după tools/date.py)

Scrie public/data/auto.bin.gz și adaugă la sfârșitul lui strazi.json numele care lipsesc.
"""
from strange import strange
import sys, math, json, gzip, time, collections as C
import numpy as np, pyarrow.parquet as pq, shapely, networkx as nx
from shapely.geometry import box
from shapely.ops import substring, polygonize
SRC, OUT = sys.argv[1], 'public/data'
X0, Y0 = 26.1025, 44.4353; KX, KY = 111320*math.cos(math.radians(Y0)), 111132
B = json.load(open(f'{OUT}/meta.json'))['zona']; AREA = box((B[0]-X0)*KX, (B[1]-Y0)*KY, (B[2]-X0)*KX, (B[3]-Y0)*KY).buffer(1200); t0 = time.time()
def log(*a): print(f'[{time.time()-t0:5.1f}s]', *a, flush=True)
# viteze medii de oraș, cu semafoare cu tot (km/h); nu e trafic în timp real
VIT = dict(motorway=85, trunk=42, primary=28, secondary=25, tertiary=22, unclassified=21, residential=17, living_street=10, service=9, unknown=12)
seg = pq.read_table(f'{SRC}/segment.parquet', columns=['id', 'names', 'subtype', 'class', 'subclass', 'connectors', 'geometry', 'access_restrictions', 'prohibited_transitions', 'speed_limits', 'road_flags']).to_pylist()
def acces(s, m):
    """(înainte, înapoi, doar pentru riverani) la fracția m din segment; regula pentru mașini bate regula generală"""
    gen, mv, dest, sens = True, None, False, [True, True]
    for a in s['access_restrictions'] or []:
        w = a.get('when') or {}; b = a.get('between'); u = w.get('using') or []; mod = w.get('mode')
        if b and not b[0] <= m <= b[1]: continue
        if w.get('during') or w.get('vehicle') or w.get('recognized'): continue
        if mod is not None and not {'motor_vehicle', 'car', 'vehicle'} & set(mod): continue
        ok = a['access_type'] != 'denied'
        if u:
            if ok and {'at_destination', 'as_customer'} & set(u): dest = True
            continue
        h = w.get('heading')
        if h: sens[0 if h == 'forward' else 1] = ok; continue
        if mod is None: gen = ok
        else: mv = ok
    ok = gen if mv is None else mv
    if not ok and dest: ok = True
    return ok and sens[0], ok and sens[1], dest
E = []; dupa = C.defaultdict(list); oprit = []
for s in seg:
    if s['subtype'] != 'road' or s['class'] not in VIT: continue
    g = shapely.transform(shapely.from_wkb(s['geometry']), lambda a: (a-[X0, Y0])*[KX, KY])
    if not AREA.intersects(g): continue
    fl = str(s['road_flags'])
    if 'is_abandoned' in fl or 'is_under_construction' in fl: continue
    v = VIT[s['class']]+(4 if 'is_link' in fl and s['class'] != 'motorway' else 0)
    for q in s['speed_limits'] or []:
        if (q.get('max_speed') or {}).get('unit') == 'km/h' and not q.get('when'): v = min(v, q['max_speed']['value'])
    cs = sorted(s['connectors'] or [], key=lambda k: k['at'])
    for a, b in zip(cs, cs[1:]):
        if b['at']-a['at'] < 1e-9: continue
        f, r, d = acces(s, (a['at']+b['at'])/2)
        if not (f or r): continue
        e = substring(g, a['at'], b['at'], normalized=True)
        if e.length < .05: continue
        dupa[s['id']].append(len(E)); E.append([a['connector_id'], b['connector_id'], e, (s['names'] or {}).get('primary'), v, f | r << 1 | d << 2 | ('is_tunnel' in fl) << 4])
    if s['prohibited_transitions']: oprit.append(s)
# doar partea din care poți ieși și în care poți intra
D = nx.DiGraph()
for u, v, e, n, w, f in E:
    if f & 1: D.add_edge(u, v)
    if f & 2: D.add_edge(v, u)
main = max(nx.strongly_connected_components(D), key=len); log('noduri', len(main), 'din', D.number_of_nodes())
# sensurile giratorii: inele aproape rotunde, făcute numai din străzi cu sens unic, parcurse invers acelor de ceas
uni = [i for i, x in enumerate(E) if x[5] & 3 in (1, 2) and x[0] in main and x[1] in main]; rot = set(); inele = 0
tree = shapely.STRtree([E[i][2] for i in uni])
for p in polygonize([E[i][2] for i in uni]):
    P = p.exterior.length
    if not 45 < P < 560 or 4*math.pi*p.area/P**2 < .82: continue
    r = p.exterior.buffer(.1); k = [uni[j] for j in tree.query(r) if r.contains(E[uni[j]][2])]; c = p.centroid; ok = len(k) > 1
    for i in k:
        q = np.asarray(E[i][2].coords); q = q if E[i][5] & 1 else q[::-1]; a = np.arctan2(q[:, 1]-c.y, q[:, 0]-c.x); ok &= float(np.sum((np.diff(a)+math.pi) % (2*math.pi)-math.pi)) > 0
    if ok: rot |= set(k); inele += 1
log('sensuri giratorii', inele, 'cu', len(rot), 'bucăți')
names = json.load(open(f'{OUT}/strazi.json')); nid = {n: i for i, n in enumerate(names)}
def nm(n):
    n = n or ''
    if n not in nid: nid[n] = len(names); names.append(n)
    return nid[n]
idx, nodes, nou = {}, [], {}; EU, EV, EL, EN, ES, EF, EO, PT = [], [], [], [], [], [], [0], []
def node(c, p):
    if c not in idx: idx[c] = len(nodes); nodes.append(p)
    return idx[c]
for i, (u, v, e, n, w, f) in enumerate(E):
    if u not in main or v not in main: continue
    nou[i] = len(EU); L = e.length; p = np.asarray(e.simplify(.6).coords)
    EU.append(node(u, p[0])); EV.append(node(v, p[-1])); EL.append(round(L*2)); EN.append(nm(n)); ES.append(int(w)); EF.append(f | (i in rot) << 3); PT.extend(p[1:-1].tolist()); EO.append(len(PT))
# viraje interzise: (stradă din care vii, stradă în care n-ai voie), ambele cu sens
def la(i, c, spre): # bucata i mers spre / dinspre conectorul c
    u, v = E[i][0], E[i][1]; return [2*nou[i]+s for s, z in ((0, v if spre else u), (1, u if spre else v)) if z == c and E[i][5] >> s & 1]
R = set(); lungi = 0
for s in oprit:
    for t in s['prohibited_transitions']:
        w = t.get('when') or {}
        if w.get('during') or w.get('vehicle') or w.get('using') or (w.get('mode') and not {'motor_vehicle', 'car', 'vehicle'} & set(w['mode'])): continue
        if len(t['sequence']) != 1: lungi += 1; continue
        c, k = t['sequence'][0]['connector_id'], t['sequence'][0]['segment_id']; hs = w.get('heading'); hf = t.get('final_heading')
        A = [d for i in dupa[s['id']] if i in nou for d in la(i, c, True) if not hs or d & 1 == (hs == 'backward')]; Z = [d for i in dupa[k] if i in nou for d in la(i, c, False) if not hf or d & 1 == (hf == 'backward')]
        R |= {(a, z) for a in A for z in Z}
R = sorted(R); log('viraje interzise', len(R), 'în mai mulți pași (lăsate)', lungi)
Q = lambda a: np.round(np.asarray(a, float).reshape(-1, 2)*2).astype('<i2').tobytes()
assert np.abs(np.asarray(nodes)).max() < 16380 and max(EL) < 65536
raw = np.array([0x41505233, len(nodes), len(EU), len(PT), len(R)], '<u4').tobytes()+b''.join(np.array(x, '<u4').tobytes() for x in (EU, EV, EO))+np.array(R, '<u4').tobytes()+Q(nodes)+Q(PT)+np.array(EL, '<u2').tobytes()+np.array(EN, '<u2').tobytes()+np.array(ES, 'u1').tobytes()+np.array(EF, 'u1').tobytes()
z = gzip.compress(strange(raw, 2, 2), 9, mtime=0); open(f'{OUT}/auto.bin.gz', 'wb').write(z); json.dump(names, open(f'{OUT}/strazi.json', 'w'), ensure_ascii=False, separators=(',', ':'))
log('scris', len(nodes), 'noduri', len(EU), 'străzi', len(raw)//1024, 'KB →', len(z)//1024, 'KB')
