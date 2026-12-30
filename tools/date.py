"""Transformă datele Overture/OSM în fișierele folosite de aplicație.

  python tools/date.py <folder cu *.parquet> <folder de lucru>

Scrie direct în public/data: graf.bin.gz, strazi.json, numere.json, locuri.json, statii.json, repere.json
și în folderul de lucru: straturile GeoJSON din care tools/placi.mjs face harta.
"""
from adrese import curata
from strange import strange
import sys, math, json, gzip, pickle, random, re, time, unicodedata, collections as C
import numpy as np, pyarrow.parquet as pq, shapely, networkx as nx
from shapely import STRtree
from shapely.geometry import Point, LineString, Polygon, box
from shapely.ops import substring, unary_union
sys.path.insert(0, 'tools')
import repere as RP

SRC, TMP = sys.argv[1], sys.argv[2]
OUT = 'public/data'
X0, Y0 = 26.1025, 44.4353                       # Piața Universității
KX, KY = 111320 * math.cos(math.radians(Y0)), 111132
B = (25.955, 44.328, 26.238, 44.5475)            # zona acoperită: tot Bucureștiul, plus marginile (Popești, Chiajna, Pipera, Mogoșoaia)
BM = ((B[0]-X0)*KX, (B[1]-Y0)*KY, (B[2]-X0)*KX, (B[3]-Y0)*KY)
AREA = box(*BM)
random.seed(7)
t0 = time.time()
def log(*a): print(f'[{time.time()-t0:5.1f}s]', *a, flush=True)
def T(n, c): return pq.read_table(f'{SRC}/{n}.parquet', columns=c).to_pylist()
def G(b): return shapely.transform(shapely.from_wkb(b), lambda a: (a-[X0, Y0])*[KX, KY])
def name(x): return (x['names'] or {}).get('primary')
def plain(s): return ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if unicodedata.category(c) != 'Mn')
def polys(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [p for q in getattr(g, 'geoms', []) for p in polys(q)]

# ------------------------------------------------------------------ straturi
def dump(layer, feats):
    """feats: (geometrie în metri, proprietăți)"""
    with open(f'{TMP}/{layer}.ndjson', 'w') as f:
        n = 0
        for g, p in feats:
            if g.is_empty: continue
            g = shapely.transform(g, lambda a: np.round(a/[KX, KY]+[X0, Y0], 7))
            f.write(json.dumps(dict(type='Feature', properties=p, geometry=shapely.geometry.mapping(g)), separators=(',', ':'))+'\n'); n += 1
    log(layer, n)

# ------------------------------------------------------------------ străzi și graful pietonal
WID = dict(motorway=14, trunk=13, primary=11.5, secondary=10, tertiary=9, residential=6.5, unclassified=6.5, living_street=5.5,
           pedestrian=6, service=3.6, unknown=3.6, footway=1.8, steps=2, path=1.7, cycleway=1.8, track=3)
RANK = dict(motorway=1, trunk=1, primary=1, secondary=2, tertiary=3, residential=4, unclassified=4, living_street=4, pedestrian=4)
seg = T('segment', ['names', 'subtype', 'class', 'subclass', 'connectors', 'geometry', 'access_restrictions', 'road_flags', 'level_rules'])

def foot_ok(s):
    """se poate merge pe jos? regula mai precisă (foot) bate regula generală"""
    gen, foot = True, None
    for a in s['access_restrictions'] or []:
        w = a.get('when') or {}
        if w.get('heading') or w.get('during') or w.get('vehicle'): continue
        m = w.get('mode'); ok = a['access_type'] != 'denied'
        if m is None: gen = ok if not w.get('using') else gen
        elif 'foot' in m: foot = ok
    return gen if foot is None else foot

roads, rails, edges = [], [], []
for s in seg:
    g = G(s['geometry'])
    if not g.intersects(AREA): continue
    if s['subtype'] == 'rail':
        rails.append((s['class'], g)); continue
    if s['subtype'] != 'road': continue
    c = s['class']; fl = str(s['road_flags']); tun = 'is_tunnel' in fl
    if not tun: roads.append((g, dict(k=RANK.get(c, 5 if WID.get(c, 3) > 3 else 6), w=WID.get(c, 3.5), **({'n': name(s)} if name(s) else {})), s['subclass']))
    if c in ('motorway', 'cycleway') or not foot_ok(s): continue
    kind = 2 if c == 'steps' else 3 if s['subclass'] == 'crosswalk' else 1 if c in ('footway', 'path', 'track') else 4 if c in ('service', 'unknown') else 0
    cs = sorted(s['connectors'] or [], key=lambda k: k['at'])
    for a, b in zip(cs, cs[1:]):
        if b['at']-a['at'] < 1e-9: continue
        e = substring(g, a['at'], b['at'], normalized=True)
        if e.length < .05 or not AREA.buffer(150).contains(e): continue
        edges.append([a['connector_id'], b['connector_id'], e, name(s), kind])
W = nx.Graph()
for i, (u, v, e, n, k) in enumerate(edges):
    if u != v and (not W.has_edge(u, v) or edges[W[u][v]['i']][2].length > e.length): W.add_edge(u, v, i=i)
main = max(nx.connected_components(W), key=len)
log('graf: noduri', len(main), 'din', W.number_of_nodes())
# trotuarele fără nume iau numele străzii paralele de lângă ele
nam = [(g, p['n']) for g, p, _ in roads if 'n' in p]
tree = STRtree([g for g, _ in nam])
def bearing(l, at):
    a, b = l.interpolate(max(0, at-6)), l.interpolate(min(l.length, at+6))
    return math.atan2(b.y-a.y, b.x-a.x)
def borrow(e):
    m = e.interpolate(.5, normalized=True); h = bearing(e, e.length/2); best = None
    for i in tree.query(m.buffer(24)):
        g, n = nam[i]; d = g.distance(m)
        if d > 24: continue
        q = abs(math.sin(h-bearing(g, g.project(m))))
        if q < .42 and (best is None or d < best[0]): best = (d, n)
    return best and best[1]
names, nid = [''], {'': 0}
def nm(n):
    n = n or ''
    if n not in nid: nid[n] = len(names); names.append(n)
    return nid[n]
idx = {}; nodes = []; EU, EV, EL, EN, EK, EO, PT = [], [], [], [], [], [0], []
def node(c, p):
    if c not in idx: idx[c] = len(nodes); nodes.append(p)
    return idx[c]
for u, v, d in W.edges(data=True):
    if u not in main: continue
    a, b, e, n, k = edges[d['i']]
    if n is None and k == 1 and e.length > 6: n = borrow(e)
    L = e.length; e = e.simplify(.35); p = np.asarray(e.coords)
    EU.append(node(a, p[0])); EV.append(node(b, p[-1])); EL.append(round(L*10)); EN.append(nm(n)); EK.append(k)
    PT.extend(p[1:-1].tolist()); EO.append(len(PT))
Q = lambda a: np.round(np.asarray(a, float).reshape(-1, 2)*2).astype('<i2').tobytes()   # din jumătate în jumătate de metru
head = np.array([0x41505232, len(nodes), len(EU), len(PT)], '<u4').tobytes()
raw = head+np.array(EU, '<u4').tobytes()+np.array(EV, '<u4').tobytes()+np.array(EO, '<u4').tobytes()+Q(nodes)+Q(PT)+np.minimum(EL, 65535).astype('<u2').tobytes()+np.array(EN, '<u2').tobytes()+np.array(EK, 'u1').tobytes()
open(f'{OUT}/graf.bin.gz', 'wb').write(gzip.compress(strange(raw, 10, 1), 9, mtime=0))
json.dump(names, open(f'{OUT}/strazi.json', 'w'), ensure_ascii=False, separators=(',', ':'))
log('graf scris', len(raw)//1024, 'KB brut, străzi cu nume', len(names)-1)

dump('strazi', [(g.simplify(.3).intersection(AREA.buffer(300)), p) for g, p, sub in roads if sub != 'sidewalk'])
dump('sine', [(g.intersection(AREA), dict(k='tram')) for c, g in rails if c == 'tram']+[(g.intersection(AREA), dict(k='tren')) for c, g in rails if c == 'standard_gauge'])

# ------------------------------------------------------------------ verde, apă, piețe
GREEN = {'park', 'grass', 'garden', 'flowerbed', 'cemetery', 'dog_park', 'meadow', 'recreation_ground', 'wood', 'forest', 'grassland', 'scrub'}
lu = [(G(x['geometry']), x['class']) for x in T('land_use', ['geometry', 'class'])]
ld = [(G(x['geometry']), x['class']) for x in T('land', ['geometry', 'class'])]
wt = [(G(x['geometry']), x['class']) for x in T('water', ['geometry', 'class'])]
big = AREA.buffer(400)
def merged(it): return [p.simplify(.6) for p in polys(unary_union([g.buffer(0).intersection(big) for g in it if g.geom_type.endswith('Polygon') and g.intersects(big)])) if p.area > 25]
dump('verde', [(p, {}) for p in merged([g for g, c in lu+ld if c in GREEN])])
dump('apa', [(p, {}) for p in merged([g for g, c in wt if c != 'swimming_pool'])])
dump('piete', [(p, {}) for p in merged([g for g, c in lu if c in ('pedestrian', 'plaza')])])
def crown(p, r):
    a0 = random.random(); return Polygon([(p.x+r*math.cos(a0+k*math.pi/3), p.y+r*math.sin(a0+k*math.pi/3)) for k in range(6)])
tr = [g for g, c in ld if c == 'tree' and g.geom_type == 'Point' and g.within(AREA)]
dump('copaci', [(crown(g, 2.1+random.random()*1.5), dict(h=round(5+random.random()*4, 1))) for g in tr])

# ------------------------------------------------------------------ clădiri și umbre
maj = unary_union([g for g, p, _ in roads if p['k'] <= 2]); shapely.prepare(maj)
bl = []; toate = []
for x in T('building', ['id', 'names', 'geometry', 'height', 'num_floors', 'is_underground']):
    if x['is_underground']: continue
    g = G(x['geometry'])
    if not g.intersects(AREA): continue
    toate.append(dict(id=x['id'], g=g, n=name(x)))
    for p in polys(g):
        p = p.simplify(.2)
        if p.area < 8 or not p.is_valid: continue
        a = p.area; r = random.random()
        if x['height']: h = x['height']
        elif x['num_floors']: h = x['num_floors']*3.2+1
        elif a < 45: h = 3+r
        elif a > 260 and maj.distance(p.centroid) < 45: h = 22+r*9
        elif a > 1500: h = 15+r*9
        elif a > 350: h = 11+r*10
        elif a > 140: h = 8+r*6
        else: h = 5+r*4
        bl.append((p, round(min(h, 150), 1), int(x['height'] is None and x['num_floors'] is None), x['id'][:8]))
log('clădiri', len(bl), 'cu înălțime estimată', sum(b[2] for b in bl))
# clădirile faimoase au modelul lor (tools/repere.py), făcut din prisme colorate
parti = [dict(x, g=G(x['geometry'])) for x in T('building_part', ['building_id', 'height', 'min_height', 'is_underground', 'roof_shape', 'roof_height', 'geometry'])]
def cheie(r):
    if r[1]: return r[1] if isinstance(r[1], str) else ((r[1][0]-X0)*KX, (r[1][1]-Y0)*KY)
    if r[0] == 'cotroceni': return next(b['id'][:8] for b in toate if b['n'] == 'Palatul Cotroceni')
    q = Point((26.10221-X0)*KX, (44.43475-Y0)*KY); return min(toate, key=lambda b: b['g'].distance(q))['id'][:8]
faima = {r[0]: (cheie(r), r) for r in RP.LISTA}; ale_lor = {i for k, _ in faima.values() if isinstance(k, str) for i in k.split()}
casa = lambda p, h: p.area < 420 and h < 15                     # acoperișuri din țiglă, pe case
dump('cladiri', [(p, dict(h=h, t=i % 4, a=1 if p.area > 90 else 0, **({'c': 1} if casa(p, h) else {}))) for i, (p, h, _, k) in enumerate(bl) if k not in ale_lor])
pr = []; repere = []
for k, (i, r) in faima.items():
    b, pp = RP.gaseste(toate, parti, i); m = RP.model(r, b, pp); g = unary_union([x[0] for x in m]) if r[0] != 'parlament' else b['g']; c = g.centroid if g.convex_hull.contains(g.centroid) else g.representative_point()
    pr += [(q, dict(c=col, h=z1, r=k, **({'b': z0} if z0 else {}))) for q, z0, z1, col, _ in RP.etaje(m, k)]
    a = math.radians(RP.INTRARE.get(k, r[5]-13)); raza = LineString([(c.x, c.y), (c.x+400*math.sin(a), c.y+400*math.cos(a))]); u = raza.intersection(g.convex_hull); e = u.coords[-1]
    e = (e[0]+7*math.sin(a), e[1]+7*math.cos(a)) if u.length > 26 else (c.x, c.y)
    repere.append(dict(k=k, n=r[2], c=r[3], r=r[6], t=r[7], p=[round(c.x), round(c.y)], i=[[round(e[0]), round(e[1])]], h=round(max(x[2] for x in m)), m=round(max(max(x[2] for x in m), math.sqrt(g.minimum_rotated_rectangle.area)))))
dump('repere', pr)
pickle.dump({**RP.obiecte(), **{k: (RP.poza(r, *RP.gaseste(toate, parti, i)), r[5]) for k, (i, r) in faima.items()}}, open(f'{TMP}/modele.pkl', 'wb'))   # pentru tools/miniaturi.py
# parcurile n-au o singură intrare: fiecare alee care le trece marginea e una
lu_n = [(G(x['geometry']), name(x)) for x in T('land_use', ['geometry', 'names'])]+[(G(x['geometry']), name(x)) for x in T('infrastructure', ['geometry', 'names'])]; lu_n = [(shapely.make_valid(Polygon(g.exterior) if g.geom_type == 'Polygon' else g), n) for g, n in lu_n if n and g.area > 5000]
umbla = [e for u, v, d in W.edges(data=True) if u in main for e in (edges[d['i']][2],)]; ut = STRtree(umbla)
for k, lon, lat, n, c, poza, rang, text in RP.LOCURI:
    q = Point((lon-X0)*KX, (lat-Y0)*KY); z = [g for g, _ in lu_n if g.contains(q)]; intr = []
    if k not in RP.INTRARI and (c == RP.PAR or k in ('satului', 'bellu')):
        z = min(z, key=lambda g: g.area); mg = z.boundary
        for j in ut.query(mg, predicate='intersects'):
            for pt in shapely.get_parts(umbla[j].intersection(mg)):
                pt = pt.centroid
                if AREA.contains(pt) and all(math.dist((pt.x, pt.y), o) > 45 for o in intr): intr.append((pt.x, pt.y))
        if k == 'satului': s0 = Point((26.0755-X0)*KX, (44.4724-Y0)*KY); intr = sorted(intr, key=lambda o: s0.distance(Point(o)))[:1]
    intr = [((a-X0)*KX, (b-Y0)*KY) for a, b in RP.INTRARI.get(k, ())] or intr
    log('loc', k, 'intrări', len(intr))
    repere.append(dict(k=k, n=n, c=c, r=rang, t=text, p=[round(q.x), round(q.y)], i=[[round(a), round(b)] for a, b in intr] or [[round(q.x), round(q.y)]], z=poza))
json.dump(dict(locuri=repere, zone=[dict(p=[round((a-X0)*KX), round((b-Y0)*KY)], n=n, k=k) for a, b, n, k in RP.ZONE]), open(f'{OUT}/repere.json', 'w'), ensure_ascii=False, separators=(',', ':'))
log('repere', len(repere), 'prisme', len(pr))
AZ, K = math.radians(250), .62                    # de unde bate soarele și cât de lungă e umbra
dx, dy = -math.sin(AZ)*K, -math.cos(AZ)*K
cell = C.defaultdict(list); S = 500
for p, h, *_ in bl:
    h = min(h, 60); ax, ay = dx*h, dy*h; c = np.asarray(p.exterior.simplify(.8).coords)
    q = [Polygon([c[i], c[i+1], c[i+1]+[ax, ay], c[i]+[ax, ay]]) for i in range(len(c)-1)]
    s = unary_union([z for z in q if z.is_valid and z.area > .1]+[p])
    for i in range(int(s.bounds[0]//S), int(s.bounds[2]//S)+1):
        for j in range(int(s.bounds[1]//S), int(s.bounds[3]//S)+1): cell[i, j].append(s)
sh = []
for (i, j), v in cell.items():
    u = unary_union(v).intersection(box(i*S, j*S, (i+1)*S, (j+1)*S))
    sh += [(p.simplify(.4), {}) for p in polys(u) if p.area > 4]
dump('umbre', sh)

# ------------------------------------------------------------------ locuri
REST = {'restaurant', 'casual_eatery', 'fast_food_restaurant', 'bar', 'coffee_shop', 'cafe'}
FF = re.compile(r'\b(kfc|burger king|mcdonald|subway|simigeria|kebab|kebap|shaorma|shaormeria|spartan|gyros|taco bell|popeyes|five guys|pizza hut|fast ?food)', re.I)
PAST = re.compile(r'cofet|patis|brutar|dulc|eclar|gelat|desert|covrig|bakery|donut|inghet|simigerie', re.I)
SUP = [('Mega Image', r'mega ?image|shop ?& ?go'), ('Carrefour', r'carrefour|^express '), ('Auchan', r'auchan'), ('Lidl', r'^lidl'), ('Kaufland', r'^kaufland'), ('Profi', r'^profi\b'), ('Penny', r'^penny'), ('La Doi Pași', r'la ?doi ?pas')]
KIT = [('ro', {'romanian_restaurant', 'eastern_european_restaurant', 'soup_restaurant'}, r'\b(hanu|crama|taverna rom|bere|mici|casa rom|carul|la mama|ciorb)'),
       ('pi', {'pizza_restaurant', 'italian_restaurant'}, r'pizz|trattor|osteria|pasta'),
       ('as', {'chinese_restaurant', 'japanese_restaurant', 'sushi_restaurant', 'vietnamese_restaurant', 'indian_restaurant', 'asian_restaurant', 'ramen_restaurant', 'thai_restaurant', 'korean_restaurant', 'asian_fusion_restaurant', 'nepalese_restaurant', 'dumpling_restaurant', 'poke_restaurant'}, r'sushi|wok|ramen|asia|china|thai|pho\b|seoul|tokyo'),
       ('ar', {'turkish_restaurant', 'lebanese_restaurant', 'middle_eastern_restaurant', 'arabian_restaurant', 'israeli_restaurant', 'doner_kebab_restaurant'}, r'leban|liban|turk|kebab|shaorma|arab'),
       ('ve', {'vegan_restaurant', 'vegetarian_restaurant', 'salad_bar', 'health_food_restaurant'}, r'vegan|raw|salad|green')]
KNOWN = {"la mama", "caru' cu bere", "hanu' lui manuc", 'lacrimi si sfinti', 'vatra'}
BAD = re.compile(r'locker|easybox|^punct |parcare|agen[tț]ie|vulcaniz|curier', re.I)
def addr(s):
    if not s: return ''
    s = re.sub(r'\s+', ' ', s.strip(' ,'))
    for a, b in ((r'^(Strada|str\.?|Str\.?)\s+', 'Str. '), (r'^(Bulevardul|Bulevard|Blvd\.?|B-dul|Bd\.?|bd\.?|Bdul\.?)\s+', 'Bd. '), (r'^([SȘŞ]oseaua|[SȘŞ]os\.?)\s+', 'Șos. '), (r'^(Pia[tțţ]a|P-[tțţ]a)\s+', 'Piața '), (r',?\s*\b(nr|Nr|NR)\b[\s.,]*(?=[\dT]|$)', ' '), (r'\s+,', ',')): s = re.sub(a, b, s)
    s = re.sub(r',?\s*(bucure[sșş]ti|bucharest|sector(ul)? ?\d|rom[aâ]nia|\d{6}).*$', '', s, flags=re.I)
    return s.strip(' ,')[:60]
def clas(n, c, prim, brand):
    low = plain(n)
    if c in REST:
        if FF.search(low) or c == 'fast_food_restaurant' or prim in ('doner_kebab_restaurant', 'sandwich_shop', 'burger_restaurant'): return 'ff'
        if prim in ('bar', 'pub', 'wine_bar', 'cocktail_bar', 'beer_bar', 'sports_bar', 'gastropub', 'irish_pub', 'hookah_bar', 'gay_bar', 'hotel_bar') or c == 'bar': return 'ba'
        if prim in ('bakery', 'dessert_shop', 'ice_cream_shop', 'chocolatier', 'candy_store', 'cupcake_shop', 'gelato_shop', 'donut_shop', 'pancake_house', 'bagel_shop') or (PAST.search(low) and c != 'restaurant'): return 'pa'
        if c in ('coffee_shop', 'cafe') or prim in ('coffee_shop', 'cafe') or 'coffee' in low: return 'ca'
        return 're'
    if c in ('food_and_beverage_store', 'convenience_store'):
        for b, r in SUP:
            if re.search(r, low): return 'su'
        return 'mi' if c == 'convenience_store' or prim in ('grocery_store', 'supermarket', 'convenience_store', 'fruits_and_vegetables', 'butcher_shop', 'cheese_shop') else None
    if c == 'shopping_mall': return 'ma'
    if c == 'pharmacy_and_drug_store': return None if re.match(r'dm\b', low) or 'vet' in low else 'fa'
    if c == 'bank_or_credit_union': return None if 'atm' in low.split() else 'bn'
    if c == 'gas_station': return None if re.search(r'gpl|vulcaniz', low) else 'be'
    return None
raw_places = T('place', ['geometry', 'names', 'basic_category', 'confidence', 'taxonomy', 'addresses', 'phones', 'websites', 'brand', 'operating_status'])
P = []
for x in raw_places:
    n = name(x); b = ((x['brand'] or {}).get('names') or {}).get('primary')
    if not n or x['confidence'] < .75 or x['operating_status'] in ('permanently_closed', 'temporarily_closed'): continue
    n = re.sub(r'\s+', ' ', n).strip(' "„”')
    if not re.search(r'[A-Za-zĂÂÎȘȚăâîșț]', n):
        if not b: continue
        n = b
    if x['basic_category'] == 'gas_station' and b: n = b
    if n.isupper() and len(n) > 5: n = re.sub(r"(?<![\w'’])\w+", lambda m: m[0] if len(m[0]) < 3 else m[0].capitalize(), n.lower()).replace("'S ", "'s "); n = n[0].upper()+n[1:]
    g = G(x['geometry'])
    if not g.within(AREA) or BAD.search(n): continue
    low = plain(n); prim = (x['taxonomy'] or {}).get('primary') or ''
    c = clas(n, x['basic_category'], prim, b); tag = ''
    if c == 're':
        tag = ''.join(k for k, s, r in KIT if prim in s or re.search(r, low) or (k == 'ro' and low in KNOWN))
    if c == 'su':
        tag = next(b for b, r in SUP if re.search(r, low))
        if low.startswith('express '): n = 'Carrefour Express'
        elif tag in ('Mega Image', 'Profi') and not re.search(r'go|city|super|standard', low): n = tag
        elif tag == 'Auchan' and 'my' in low: n = 'MyAuchan'
    a = addr(((x['addresses'] or [{}])[0] or {}).get('freeform'))
    ph = next((re.sub(r'[^\d+]', '', p) for p in x['phones'] or [] if p), '')
    web = next((w for w in x['websites'] or [] if w and w.startswith('http') and len(w) < 120), '')
    # fără date de contact ale unor persoane: telefoane doar la categoriile din aplicație, niciun email
    EM = r'[\w.+-]+@[\w-]+\.\w+'
    if re.search(EM, n): continue
    if re.search(EM, a) or 'hotmail' in a.lower(): a = ''
    if re.search(EM, web) or re.fullmatch(r'https?://(www\.)?(hotmail|gmail|yahoo)\.\w+/?', web): web = ''
    if not c: ph = ''
    P.append(dict(n=n[:60], c=c or '', t=tag, a=a, p=ph, w=web.split('?')[0], x=g.x, y=g.y, conf=x['confidence']))
P.sort(key=lambda p: (not p['c'], -p['conf']))
grid = C.defaultdict(list); keep = []
def root(s): return re.sub(r'[^a-z0-9]', '', re.sub(r'\b(restaurant|cafe|farmacia|bucuresti|romania|srl|bank|banca)\b', '', plain(s))) or plain(s)
for p in P:
    r = root(p['n']); k = (int(p['x']//60), int(p['y']//60)); dup = False
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for q in grid[k[0]+i, k[1]+j]:
                d = math.dist((p['x'], p['y']), (q['x'], q['y']))
                if d < 60 and (r == q['r'] or (len(r) > 4 and len(q['r']) > 4 and (r in q['r'] or q['r'] in r))): dup = True
    if not dup: p['r'] = r; grid[k].append(p); keep.append(p)
# același magazin trecut de două ori în sursă, cu adresa scrisă altfel (Piața Rosetti 3 / 1–3 Piața C. A. Rosetti)
def strada_nr(a):
    w = re.sub(r'[^a-z0-9 ]', ' ', plain(a)).split(); return {x for x in w if len(x) > 4 and x.isalpha() and x not in ('piata', 'calea', 'strada', 'bulevardul', 'splaiul')}, {x for x in w if x[0].isdigit()}
fam = C.defaultdict(list); out = []
for p in keep:
    if p['c'] and p['a']:
        s, k = strada_nr(p['a'])
        if s and k:
            if any(math.dist((p['x'], p['y']), (q['x'], q['y'])) < 260 and s & S and k & K for q, S, K in fam[p['r']]): continue
            fam[p['r']].append((p, s, k))
    out.append(p)
log('aceeași adresă, scoase', len(keep) - len(out)); keep = out
log('locuri', len(P), 'fără dubluri', len(keep), C.Counter(p['c'] for p in keep))
cols = dict(n=[p['n'] for p in keep], c=[p['c'] for p in keep], t=[p['t'] for p in keep], a=[curata(p['a']) for p in keep], p=[p['p'] for p in keep], w=[p['w'] for p in keep],
            x=[round(p['x']) for p in keep], y=[round(p['y']) for p in keep])
json.dump({k: v for k, v in cols.items() if k not in 'pw'}, open(f'{OUT}/locuri.json', 'w'), ensure_ascii=False, separators=(',', ':')); json.dump({k: cols[k] for k in 'pw'}, open(f'{OUT}/detalii.json', 'w'), ensure_ascii=False, separators=(',', ':'))

# ------------------------------------------------------------------ numere pe străzi, aflate din adresele locurilor
NR = C.defaultdict(lambda: C.defaultdict(list)); cuv = lambda q: [w for w in re.sub(r'[^a-z0-9 ]', ' ', plain(q)).split() if len(w) > 1 or w.isdigit()]
TIP = {'strada', 'str', 'bulevardul', 'bd', 'soseaua', 'sos', 'calea', 'aleea', 'splaiul', 'intrarea', 'piata', 'drumul', 'prelungirea', 'general', 'dr', 'doctor', 'prof', 'sfantul', 'sf'}
nw = [set(cuv(n))-TIP for _, n in nam]; ales = 0
for x in raw_places:
    q = re.match(r'^(\D*(?:\d+ (?:[A-Za-zĂÂÎȘȚăâîșț]\D+))?)[ ,]+(\d{1,3})(?:[ \-–/,]*[A-Za-z]?\b.*)?$', addr(((x['addresses'] or [{}])[0] or {}).get('freeform')))
    if not q or x['confidence'] < .4: continue
    w = [t for t in cuv(q[1]) if t not in TIP]; nr = int(q[2]); g = G(x['geometry']); best = None
    if not w or not nr or not g.within(AREA): continue
    for i in tree.query(g.buffer(110)):
        if w[-1] in nw[i] and len(set(w)-nw[i]) <= len(w)//2:
            d = nam[i][0].distance(g)
            if d < 110 and (best is None or d < best[0]): best = (d, nam[i][1])
    if best and best[1] in nid: NR[nid[best[1]]][nr].append((g.x, g.y)); ales += 1
num = {}
for s, v in NR.items():
    o = []
    for nr, pts in sorted(v.items()):
        gr = []                                    # aceeași stradă și același număr pot fi în două localități
        for p in pts:
            for z in gr:
                if math.dist(p, z[0]) < 160: z.append(p); break
            else: gr.append([p])
        for z in gr: m = np.median(np.array(z), axis=0); o += [nr, round(m[0]), round(m[1])]
    num[s] = o
json.dump(num, open(f'{OUT}/numere.json', 'w'), separators=(',', ':')); log('numere', ales, 'adrese,', sum(len(v) for v in num.values())//3, 'numere pe', len(num), 'străzi')

# ------------------------------------------------------------------ stații
M = {'M1': ['Dristor 2', 'Piața Muncii', 'Piața Iancului', 'Obor', 'Ștefan cel Mare', 'Piața Victoriei 1', 'Gara de Nord 1', 'Basarab 1', 'Crângași', 'Petrache Poenaru', 'Grozăvești', 'Eroilor', 'Izvor', 'Piața Unirii 1', 'Timpuri Noi', 'Mihai Bravu', 'Dristor 1', 'Nicolae Grigorescu 1', 'Titan', 'Costin Georgian', 'Republica', 'Pantelimon'],
     'M2': ['Pipera', 'Aurel Vlaicu', 'Aviatorilor', 'Piața Victoriei 2', 'Piața Romană', 'Universitate', 'Piața Unirii 2', 'Tineretului', 'Eroii Revoluției', 'Constantin Brâncoveanu', 'Piața Sudului', 'Apărătorii Patriei', 'Dimitrie Leonida', 'Berceni', 'Tudor Arghezi'],
     'M3': ['Preciziei', 'Păcii', 'Gorjului', 'Lujerului', 'Politehnica', 'Eroilor', 'Izvor', 'Piața Unirii 1', 'Timpuri Noi', 'Mihai Bravu', 'Dristor 1', 'Nicolae Grigorescu 1', '1 Decembrie 1918', 'Nicolae Teclu', 'Anghel Saligny'],
     'M4': ['Gara de Nord 2', 'Basarab 2', 'Grivița', '1 Mai', 'Jiului', 'Parc Bazilescu', 'Laminorului', 'Străulești'],
     'M5': ['Eroilor 2', 'Academia Militară', 'Orizont', 'Favorit', 'Tudor Vladimirescu', 'Parc Drumul Taberei', 'Romancierilor', 'Constantin Brâncuși', 'Râul Doamnei'],
     'M5.2': ['Romancierilor', 'Valea Ialomiței']}     # ramura mică
inf = [dict(g=G(x['geometry']).centroid, c=x['class'], n=name(x), t=dict(x['source_tags'] or [])) for x in T('infrastructure', ['geometry', 'class', 'names', 'source_tags'])
       if x['class'] in ('subway_station', 'stop_position', 'bus_stop', 'platform', 'railway_station', 'railway_halt')]
SX = {}
for x in inf:
    if x['c'] == 'subway_station' and not (x['n'] == '1 Mai' and '1 Mai' in SX): SX.setdefault(x['n'], x['g'])
ST = []; inside = AREA.buffer(-30)
seen = {}
for l, ss in M.items():
    l = l[:2]
    for s in ss:
        if s not in SX: log('lipsește', l, s); continue
        g = SX[s]; b = re.sub(r' [12]$', '', s) if s not in ('1 Mai',) else s
        if not g.within(inside): continue
        o = seen.setdefault(b, dict(m='m', n=b, l=[], pts=[]))
        if l not in o['l']: o['l'].append(l)
        q = [round(g.x), round(g.y)]
        if q not in o['pts']: o['pts'].append(q)
ST += list(seen.values())
for x in inf:
    if x['c'] in ('railway_station', 'railway_halt') and x['n'] and x['g'].within(inside) and not re.search(r'Depou|P\. Mac|PO$|Aeroport T', x['n']):
        n = {'București Nord': 'Gara de Nord', 'București Obor': 'Gara Obor', 'București Basarab': 'Gara Basarab', 'București Basarab Haltă': 'Halta Basarab', 'București Carpați': 'Halta Carpați', 'București Sud Gr. Călători': 'Gara București Sud', 'București Titan Sud': 'Gara Titan Sud', 'București Progresu': 'Gara Progresul'}.get(x['n'], re.sub(r'^(București )?(?!Gara|Halta)', 'Gara ', x['n']) if x['c'] == 'railway_station' else 'Halta '+x['n'])
        ST.append(dict(m='g', n=n, l=[], pts=[[round(x['g'].x), round(x['g'].y)]]))
def refs(t):
    out = []
    for r in re.split(r'[;,. ]+', re.sub(r'(\d) ?[bB]\b', r'\1B', t.get('ref') or t.get('route_ref') or '')):
        r = r.strip()
        if re.fullmatch(r'(N\d{1,3}|\d{1,3}B?)', r) and not (len(r) == 2 and r[0] == '0'): out.append(r)
    return out
def kind(r): return 'n' if r[0] == 'N' else 't' if int(r.rstrip('B')) < 60 else 'o' if int(r.rstrip('B')) < 100 else 'b'
stops = C.defaultdict(list)
for x in inf:
    t = x['t']
    if x['c'] not in ('stop_position', 'bus_stop', 'platform') or not x['n'] or not x['g'].within(inside): continue
    if t.get('subway') == 'yes' or t.get('train') == 'yes' or t.get('railway') in ('stop', 'platform') and t.get('tram') != 'yes': continue
    R = refs(t); K = {kind(r) for r in R}; n = re.sub(r'\bSf\.? ', 'Sfântul ', x['n']).strip(); q = (x['g'].x, x['g'].y)
    if t.get('tram') == 'yes' or t.get('railway') == 'tram_stop': stops['t', n].append((q, [r for r in R if kind(r) == 't'])); 
    else:
        if t.get('trolleybus') == 'yes' or 'o' in K: stops['o', n].append((q, [r for r in R if kind(r) == 'o']))
        if K & {'b', 'n'} or ('o' not in K and t.get('trolleybus') != 'yes'): stops['b', n].append((q, [r for r in R if kind(r) in 'bn']))
def order(r): return (r[0] == 'N', int(re.sub(r'\D', '', r)), r)
for (m, n), v in stops.items():
    groups = []
    for q, r in v:
        for gr in groups:
            if any(math.dist(q, z[0]) < 260 for z in gr): gr.append((q, r)); break
        else: groups.append([(q, r)])
    for gr in groups:
        ls = sorted({r for _, rr in gr for r in rr}, key=order); pts = []
        for q, _ in gr:
            if all(math.dist(q, z) > 18 for z in pts): pts.append(q)
        ST.append(dict(m=m, n=n, l=ls, pts=[[round(a), round(b)] for a, b in pts]))
log('stații', C.Counter(s['m'] for s in ST), 'fără linii', C.Counter(s['m'] for s in ST if not s['l']))
from scipy.interpolate import PchipInterpolator as Pc
def curve(ps):
    ps = np.array(ps); t = np.r_[0, np.cumsum(np.sqrt(np.linalg.norm(np.diff(ps, axis=0), axis=1)))]; s = np.linspace(0, t[-1], len(ps)*12)
    return [[round(float(a), 5), round(float(b), 5)] for a, b in np.c_[Pc(t, ps[:, 0])(s)/KX+X0, Pc(t, ps[:, 1])(s)/KY+Y0]]
lines = {l: curve([(SX[s].x, SX[s].y) for s in ss if s in SX]) for l, ss in M.items()}
json.dump(dict(statii=ST, linii=lines), open(f'{OUT}/statii.json', 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(dict(origine=[X0, Y0], zona=B, sursa='Overture Maps 2026-12-16.0 / OpenStreetMap'), open(f'{OUT}/meta.json', 'w'), ensure_ascii=False)
log('gata')
