"""Liniile de metrou, tramvai, autobuz și troleibuz, din orarul oficial TPBI (GTFS).

  python tools/transport.py <arhiva.zip>              (după tools/date.py)

Scrie public/data/linii.json. Orarul e pe trasee, nu pe curse: ordinea stațiilor, minutele dintre ele
și câte plecări sunt în fiecare oră, în zile lucrătoare, sâmbăta și duminica.
"""
import sys, io, csv, json, math, zipfile, time, collections as C, unicodedata
import numpy as np, shapely
from shapely.geometry import LineString, Point
OUT = 'public/data'; X0, Y0 = 26.1025, 44.4353; KX, KY = 111320*math.cos(math.radians(Y0)), 111132; t0 = time.time()
def log(*a): print(f'[{time.time()-t0:5.1f}s]', *a, flush=True)
Z = zipfile.ZipFile(sys.argv[1]); rd = lambda n: csv.DictReader(io.TextIOWrapper(Z.open(n), 'utf-8-sig'))
B = json.load(open(f'{OUT}/meta.json'))['zona']; plain = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if c.isalnum())
M = lambda lon, lat: ((float(lon)-X0)*KX, (float(lat)-Y0)*KY)
stops = {s['stop_id']: s for s in rd('stops.txt')}; routes = {r['route_id']: r for r in rd('routes.txt')}
FEL = {'0': 't', '1': 'm', '3': 'b', '11': 'o'}; ZILE = dict(LV=(0,), LD=(0, 1, 2), S=(1,), SD=(1, 2), D=(2,)); IMP = (5, 1, 1)
cal = {c['service_id']: c for c in rd('calendar.txt')}; log('valabil', {(c['start_date'], c['end_date']) for c in cal.values()})
trips = {t['trip_id']: t for t in rd('trips.txt') if routes[t['route_id']]['route_short_name'] != 'City Tour'}
sh = C.defaultdict(list)
for s in rd('shapes.txt'): sh[s['shape_id']].append((int(s['shape_pt_sequence']), *M(s['shape_pt_lon'], s['shape_pt_lat'])))
def sec(t):
    if not t.strip(): return None                # stații fără oră în orar: o punem între vecine
    h, m, s = t.split(':'); return int(h)*3600+int(m)*60+int(s)
st = C.defaultdict(list)
for x in rd('stop_times.txt'):
    if x['trip_id'] in trips: st[x['trip_id']].append((int(x['stop_sequence']), x['stop_id'], sec(x['arrival_time'] or x['departure_time']), sec(x['departure_time'] or x['arrival_time'])))
log('curse', len(st))
G = C.defaultdict(lambda: C.defaultdict(list))
for t, v in st.items():
    v.sort(); k = [i for i, x in enumerate(v) if x[2] is not None]; q = trips[t]
    if len(k) < 2: continue
    if len(k) < len(v): v[:] = [(x[0], x[1], *(2*[float(np.interp(i, k, [v[j][2] for j in k]))] if x[2] is None else x[2:])) for i, x in enumerate(v)]
    G[(q['route_id'], q['direction_id'])][tuple(x[1] for x in v)].append((q, v))
stat = json.load(open(f'{OUT}/statii.json'))['statii']; metro = [s for s in stat if s['m'] == 'm']
# orarul e scris fără diacritice: le luăm din numele de străzi și de stații de pe hartă
fd = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn'); cuv = C.defaultdict(C.Counter)
for t in json.load(open(f'{OUT}/strazi.json'))+[q['n'] for q in stat]*3+[z['n'] for z in json.load(open(f'{OUT}/repere.json'))['zone']]*3:
    for w in t.replace('-', ' ').split(): cuv[fd(w).lower()][w] += 1
cuv = {k: v.most_common(1)[0][0] for k, v in cuv.items()}
def dia(s):
    o = []
    for w in s.split(' '):
        q = cuv.get(w.lower()) if fd(w) == w else None; o.append(w if q is None or q.lower() == w.lower() else q if w[:1].isupper() == q[:1].isupper() else q[:1].swapcase()+q[1:])
    return ' '.join(o).replace('Sf.', 'Sf.').strip()
sup = [q for q in stat if q['m'] in 'tbo']; celule = C.defaultdict(list)
for q in sup:
    for a, b in q['pts']: celule[(a//300, b//300)].append((a, b, q['n']))
def nume(n, x, y):
    k = plain(n); c = [(math.hypot(a-x, b-y), m) for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b, m in celule[(x//300+i, y//300+j)] if plain(m) == k]
    return min(c)[1] if c else dia(n)
idx, SS, linii = {}, [], C.OrderedDict(); fara = set()
def statie(i, fel):
    if i in idx: return idx[i]
    s = stops[i]; x, y = M(s['stop_lon'], s['stop_lat']); p = stops.get(s['parent_station']) if s['parent_station'] else None; n = (p or s)['stop_name'].strip(); r = [n, round(x), round(y)]
    if fel == 'm':
        k = [m for m in metro if min(math.hypot(a-x, b-y) for a, b in m['pts']) < 650]; b = [m for m in k if plain(m['n']) == plain(n)] or sorted(k, key=lambda m: min(math.hypot(a-x, b-y) for a, b in m['pts']))[:1]
        if b: r = [b[0]['n'], round(x), round(y), [c for p in b[0]['pts'] for c in p]]
        else: fara.add(n)
    else: r[0] = nume(n, x, y)
    idx[i] = len(SS); SS.append(r); return idx[i]
aruncate = pastrate = 0
for (rid, dr), pat in G.items():
    r = routes[rid]; fel = FEL[r['route_type']]; tot = sum(len(v) for v in pat.values())
    L = linii.setdefault((fel, r['route_short_name'], r['route_color']), dict(n=r['route_short_name'], f=fel, c='#'+r['route_color'], v=[]))
    for ids, cu in sorted(pat.items(), key=lambda k: -len(k[1])):
        if len(cu) < max(3, tot*.06): aruncate += len(cu); continue
        pastrate += len(cu); T = np.array([[x[2]-v[0][3] for x in v] for _, v in cu]); t = np.maximum.accumulate(np.median(T, 0)); t[0] = 0
        h = np.zeros((3, 24))
        for q, v in cu:
            for z in ZILE[q['service_id']]: h[z, int(v[0][3])//3600 % 24] += 1
        g = [p[1:] for p in sorted(sh[cu[0][0]['shape_id']])]; ln = LineString(g) if len(g) > 1 else LineString([M(stops[i]['stop_lon'], stops[i]['stop_lat']) for i in ids]); ln = ln.simplify(4)
        c = np.asarray(ln.coords); cum = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]; at = []; a0 = 0.
        P = [M(stops[i]['stop_lon'], stops[i]['stop_lat']) for i in ids]
        # locul fiecărei stații pe linie, mereu înainte: programare dinamică pe câțiva candidați
        cand = []
        for x, y in P:
            q = []; 
            for j in range(len(c)-1):
                d = c[j+1]-c[j]; l = d@d; u = min(1, max(0, ((x-c[j][0])*d[0]+(y-c[j][1])*d[1])/l)) if l else 0; w = c[j]+d*u; q.append((math.hypot(w[0]-x, w[1]-y), cum[j]+math.sqrt(l)*u))
            q.sort(); cand.append(sorted(q[:12], key=lambda z: z[1]))
        cost = [z[0]**2 for z in cand[0]]; par = []
        for a, b in zip(cand, cand[1:]):
            n, o = [], []
            for d, s in b:
                k = [(cost[i], i) for i in range(len(a)) if a[i][1] <= s+.5]; w = min(k) if k else (1e12, 0); n.append(w[0]+d*d); o.append(w[1])
            cost = n; par.append(o)
        i = int(np.argmin(cost)); at = [cand[-1][i][1]]
        for k in range(len(par)-1, -1, -1): i = par[k][i]; at.append(cand[k][i][1])
        at.reverse(); pts = np.round(c).astype(int); d = np.diff(pts, axis=0, prepend=[[0, 0]]).ravel().tolist()
        L['v'].append(dict(d=dia((cu[0][0]['trip_headsign'] or stops[ids[-1]]['stop_name']).strip()), s=[statie(i, fel) for i in ids], t=[int(round(x/5)) for x in t], g=d, a=[int(round(x)) for x in at], h=[[int(x) for x in h[z]] for z in range(3)]))
ord_ = dict(m=0, t=1, o=2, b=3); X = sorted((l for l in linii.values() if l['v']), key=lambda l: (ord_[l['f']], len(l['n']), l['n']))
# liniile din stațiile de pe hartă vin tot din orarul oficial (fără cele de noapte)
pe = C.defaultdict(lambda: C.defaultdict(set))
for l in X:
    if l['n'][0] == 'N': continue
    for v in l['v']:
        for i in v['s'][:-1] or v['s']: pe[i][l['f']].add(l['n'])
cel2 = C.defaultdict(list)
for i, s_ in enumerate(SS): cel2[(s_[1]//200, s_[2]//200)].append(i)
sch = 0
for q in stat:
    if q['m'] not in 'tbo': continue
    k = plain(q['n']); g = set()
    for a, b in q['pts']:
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                for z in cel2[(a//200+i, b//200+j)]:
                    d = math.hypot(SS[z][1]-a, SS[z][2]-b)
                    if d < 28 or d < 90 and plain(SS[z][0]) == k: g |= pe[z][q['m']]
    if g: q['l'] = sorted(g, key=lambda n: (len(n), n)); sch += 1
D_ = json.load(open(f'{OUT}/statii.json')); D_['statii'] = stat; json.dump(D_, open(f'{OUT}/statii.json', 'w'), ensure_ascii=False, separators=(',', ':')); log('stații cu linii din orar', sch, 'fără linii', C.Counter(q['m'] for q in stat if not q['l']))
c = next(iter(cal.values())); per = [min(x['start_date'] for x in cal.values()), max(x['end_date'] for x in cal.values())]
json.dump(dict(orar=per, st=SS, l=X), open(f'{OUT}/linii.json', 'w'), ensure_ascii=False, separators=(',', ':'))
import os, gzip, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nume import aplica; log('nume îndreptate', aplica(OUT))
b = open(f'{OUT}/linii.json', 'rb').read(); log('linii', C.Counter(l['f'] for l in X), 'variante', sum(len(l['v']) for l in X), 'stații', len(SS), 'curse păstrate', pastrate, 'aruncate', aruncate, len(b)//1024, 'KB, arhivat', len(gzip.compress(b))//1024, 'KB'); log('metrou fără intrări', fara)
