"""Clădirile faimoase, ca machete: liste de prisme (contur, de la, până la, culoare).

Unde Overture/OSM are părțile clădirii (coloane, turnuri, cupole), le folosim pe acelea;
unde nu, le construim pe conturul real. Le citesc tools/date.py (harta) și tools/miniaturi.py (pozele mici).
"""
import math
import numpy as np, shapely
from shapely.geometry import Polygon, Point, box
from shapely.affinity import rotate, scale, translate

def polys(g):
    if g is None or g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [p for q in getattr(g, 'geoms', []) for p in polys(q)]
def cerc(x, y, r, n=20): return Polygon([(x+r*math.cos(2*math.pi*(i+.5)/n), y+r*math.sin(2*math.pi*(i+.5)/n)) for i in range(n)])
def drept(x, y, w, h, rot=0): return rotate(box(x-w/2, y-h/2, x+w/2, y+h/2), rot, origin=(x, y))
def axa(p):
    """centrul, lungimea, lățimea și unghiul dreptunghiului care cuprinde conturul"""
    c = np.asarray(p.minimum_rotated_rectangle.exterior.coords)[:3]; a, b = c[1]-c[0], c[2]-c[1]
    if np.hypot(*a) < np.hypot(*b): a, b = b, a
    m = p.minimum_rotated_rectangle.centroid; return m.x, m.y, float(np.hypot(*a)), float(np.hypot(*b)), math.degrees(math.atan2(a[1], a[0]))

class Model:
    fin = 1                                       # de câte ori mai multe trepte la cupole (pozele mici cer mai mult)
    def __init__(s): s.p = []
    def pune(s, g, z0, z1, c, fel='zid'):
        for q in polys(g):
            q = q.simplify(.08)
            if q.area > .15 and z1-z0 > .02: s.p.append((q, round(z0, 2), round(z1, 2), c, fel))
        return s
    def scara(s, z0, h, c, f, n):
        n = max(2, round(n*s.fin))
        for i in range(n): s.pune(f((i+.5)/n), z0+h*i/n, z0+h*(i+1)/n, c, 'acoperis')
        return s
    def cupola(s, g, z0, h, c, n=6): return s.scara(z0, h, c, lambda t: scale(g, *(2*[math.sqrt(max(0, 1-t*t))]), origin='centroid'), n)
    def ceapa(s, g, z0, h, c, n=8):
        r = lambda t: np.interp(t, [0, .12, .3, .5, .68, .82, 1], [.86, 1.05, 1.12, .92, .5, .2, .04]); return s.scara(z0, h, c, lambda t: scale(g, r(t), r(t), origin='centroid'), n)
    def con(s, g, z0, h, c, n=6): return s.scara(z0, h, c, lambda t: scale(g, 1-t, 1-t, origin='centroid'), n)
    def patru_ape(s, g, z0, h, c, n=4, pana=.96):
        lo, hi = 0, 200
        for _ in range(18): m = (lo+hi)/2; lo, hi = (m, hi) if not g.buffer(-m, join_style='mitre').is_empty else (lo, m)
        return s.scara(z0, h, c, lambda t: g.buffer(-lo*pana*t, join_style='mitre'), n)
    def mansarda(s, g, z0, h, c, adanc=3.2, n=3): return s.scara(z0, h, c, lambda t: g.buffer(-adanc*(1-(1-t)**1.7), join_style='mitre'), n)
    def doua_ape(s, g, z0, h, c, n=4, rotund=False):
        x, y, L, l, u = axa(g); k = lambda t: math.sqrt(max(0, 1-t*t)) if rotund else 1-t
        return s.scara(z0, h, c, lambda t: g.intersection(drept(x, y, L*1.02, max(.3, l*k(t)), u)), n)
    def coloane(s, a, b, n, r, z0, z1, c):
        for i in range(n): t = i/(n-1); s.pune(cerc(a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, r, 10), z0, z1, c, 'coloana')
        return s
    def palat(s, g, h, zid, acop, inalt=5, adanc=3.2, fel='mansarda', z0=0):
        s.pune(g, z0, h-.9, zid); s.pune(g.buffer(.7, join_style='mitre'), h-.9, h, zid, 'cornisa')
        if fel == 'mansarda': s.mansarda(g, h, inalt, acop, adanc)
        elif fel == 'ape': s.patru_ape(g.buffer(.7, join_style='mitre'), h, inalt, acop)
        elif fel == 'plat': s.pune(g.buffer(-.9, join_style='mitre'), h, h+.35, acop, 'acoperis')
        return s
    def parti(s, lista, zid, acop, col=None, alt=None, minim=6, cupole=False):
        """părțile din Overture; `alt(parte)` poate da altă culoare (zid, acoperiș)"""
        sus = max((x['height'] or 0 for x in lista), default=0)
        for x in sorted(lista, key=lambda x: x['height'] or 0):
            g = x['g']; forma = x['roof_shape']; c = g.centroid; H = x['height']
            if cupole and forma in (None, 'round') and H and H > sus*.68 and 7 < g.area < 75 and g.area > .8*g.convex_hull.area and 4*math.pi*g.convex_hull.area/g.convex_hull.length**2 > .86 and not any(y is not x and (y['height'] or 0) > H+.2 and y['g'].intersects(c) for y in lista):
                s.pune(g, x['min_height'] or 0, H, zid); s.cupola(g.buffer(.25), H, math.sqrt(g.area/math.pi)*.95, acop); s.pune(cerc(c.x, c.y, .16, 6), H+1, H+math.sqrt(g.area/math.pi)*.95+1.8, AUR, 'coloana'); continue
            if H is None: H = minim
            z0 = x['min_height'] or 0; w, r = (alt and alt(x, g, c, H)) or (zid, acop)
            if H-z0 < .15 or w is None: continue
            if forma in (None, 'flat', 'skillion', 'saltbox'):
                subtire = g.area < 6 and H-z0 > 3
                s.pune(g, z0, H, (col or w) if subtire else w, 'coloana' if subtire else 'zid')
                if g.area > 40 and H-z0 > 2: s.pune(g.buffer(-.7, join_style='mitre'), H, H+.3, r, 'acoperis')
                continue
            R = math.sqrt(g.area/math.pi); rh = x['roof_height'] or dict(dome=R*.95, onion=R*2.2, pyramidal=R*1.1, hipped=min(5, R*.5), round=R*.6, gabled=R*.45, mansard=4).get(forma, 3)
            rh = min(rh, H-z0); s.pune(g, z0, H-rh, w); z = H-rh
            dict(dome=s.cupola, onion=s.ceapa, pyramidal=s.con, hipped=s.patru_ape, gabled=s.doua_ape, mansard=s.mansarda, round=lambda *a: s.doua_ape(*a, rotund=True))[forma](g, z, rh, r)
        return s

# ------------------------------------------------------------------ modelele
CREM, PIATRA, ALB, ARDEZIE, CARAMIDA, AUR, ARAMA, STICLA = '#EFE2C6', '#DCCFB2', '#F5F1E8', '#66727E', '#B9583A', '#E2A93B', '#A9543A', '#7FA8BC'
def m_parlament(b, p, m):
    f, a = b['g'], sorted(p, key=lambda x: x['height']); Z = '#F3EAD6'
    m.pune(f.buffer(2, join_style='mitre'), 0, 3, '#E2D6BC'); m.pune(f, 3, 29, Z); m.pune(f.buffer(1, join_style='mitre'), 29, 31, '#E6DABF', 'cornisa')
    m.pune(f.buffer(-9, join_style='mitre'), 31, 42, Z); m.pune(f.buffer(-8.2, join_style='mitre'), 42, 43.5, '#E6DABF', 'cornisa')
    m.pune(a[0]['g'], 43.5, 58, Z); m.pune(a[0]['g'].buffer(.8, join_style='mitre'), 58, 59.5, '#E6DABF', 'cornisa')
    t = a[1]['g']; m.pune(t, 43.5, 78, Z); m.pune(t.buffer(1, join_style='mitre'), 78, 79.6, '#E6DABF', 'cornisa'); m.pune(t.buffer(-3, join_style='mitre'), 79.6, 86, Z)
def m_ateneu(b, p, m): m.parti(p, CREM, '#7D8A93', col='#FBF4E2', alt=lambda x, g, c, H: (AUR, AUR) if H > 30 else ('#E9DBBC', '#9AA3A8') if x['roof_shape'] == 'dome' and g.area < 200 else (CREM, '#8B5E48') if x['roof_shape'] in ('hipped', 'gabled') else ('#D9C9A6', '#D9C9A6') if H <= 1.2 else None)
def m_arc(b, p, m):
    p = [x for x in p if (x['height'] or 0) > .2]; arcada(m, [x['g'] for x in p if x['g'].area > 50 and (x['min_height'] or 0) < 6 and x['height'] < 21]); m.parti(p, '#E5D8BB', '#CFC0A0', alt=lambda x, g, c, H: (None, None) if H < .2 else ('#CDBE9E', '#CDBE9E') if H <= 5 else ('#F0E5CB', '#D8CAAB') if H >= 24 else None)
def arcada(m, st):
    q = Polygon(shapely.union_all(st).convex_hull); x, y, L, l, u = axa(q); gol = q.difference(shapely.union_all(st).buffer(.05)); a = math.radians(u); k = [abs((p[0]-x)*math.cos(a)+(p[1]-y)*math.sin(a)) for g in polys(gol) for p in g.exterior.coords]; w = min(sorted(k)[:max(1, len(k)//3)]) if k else 4
    n = max(4, round(5*m.fin))
    for i in range(n): t = (i+.5)/n; m.pune(gol.difference(drept(x, y, 2*w*math.sqrt(1-t*t), 60, u)), 14.6+i*5.4/n, 14.6+(i+1)*5.4/n, '#E5D8BB', 'piatra')
def m_catedrala(b, p, m): m.parti([x for x in p if x['height'] and x['height'] > 5], '#F7F1E3', '#DCA63A', alt=lambda x, g, c, H: (AUR, AUR) if H > 122 else ('#F7F1E3', '#C9B78E') if x['roof_shape'] == 'mansard' else None)
def m_patriarhia(b, p, m): m.parti(p, '#F0DDAE', '#5E6B75', col='#FBF1D8', cupole=True)
def m_stavropoleos(b, p, m): m.parti(p, '#D9BC8F', '#74503A', col='#EBD9B6', cupole=True)
def m_kretulescu(b, p, m): m.parti(p, '#BC6245', '#5B6670', col='#D07C5C', cupole=True)
def m_antim(b, p, m): m.parti(p, '#E2C99C', '#7A4B38', col='#F2E2BF', cupole=True)
def m_gheorghe(b, p, m): m.parti(p, '#F0E3C8', '#7A4B38', col='#FBF3E0', cupole=True)
def m_cec(b, p, m):
    m.parti(p, '#EAD9B4', '#6F7F8D', col='#F8EDD3', alt=lambda x, g, c, H: ('#E3CFA5', '#8DB9C9') if x['roof_shape'] == 'dome' else None)
    c = Polygon(b['g'].exterior).centroid; m.pune(cerc(c.x, c.y, 9.5, 28), 14, 25, '#EAD9B4'); m.pune(cerc(c.x, c.y, 10.2, 28), 25, 26, '#F8EDD3', 'cornisa'); m.cupola(cerc(c.x, c.y, 9.4, 28), 26, 9.5, '#7FB4C6', 7); m.pune(cerc(c.x, c.y, 1.8, 12), 35, 38, '#F8EDD3', 'coloana'); m.con(cerc(c.x, c.y, 2.2, 12), 38, 2.6, '#6F7F8D', 3)
def m_bnr(b, p, m):
    f = b['g']; m.palat(f, 18, '#E4D6B6', ARDEZIE, 4.5, 3.4); x, y, L, l, u = axa(f)
def m_victoria(b, p, m): m.parti(p, '#F4ECD9', '#B9BEC0', col='#FFFAEE')
def m_regal(b, p, m): m.parti(p, '#EADBB4', '#7B868F', col='#F7ECCF')
def m_antipa(b, p, m): m.parti(p, '#F1E3BF', '#8A9298', col='#FBF2DA')
def m_sala(b, p, m): m.parti(p, '#E9E3D6', '#8FA3AA', col='#FAF6EC')
def m_mausoleu(b, p, m): m.parti(p, '#A8483B', '#C9BCA0', col='#B65545', alt=lambda x, g, c, H: ('#D8CCB2', '#D8CCB2') if H < 8 else ('#C4634F', '#C4634F') if H < 14 else None)
def m_hotel(b, p, m):
    f = b['g']; m.pune(f, 0, 12, '#D8D2C6'); m.pune(f.buffer(1), 12, 13, '#EFEBE2', 'cornisa'); c = f.centroid; T = f.buffer(-2.5).buffer(1)
    for i in range(22): m.pune(T.buffer(-.8), 13+i*3.4, 15.2+i*3.4, '#6F8699', 'geam'); m.pune(T, 15.2+i*3.4, 16.4+i*3.4, '#F2EDE2', 'cornisa')
    m.pune(T.buffer(-7), 87.8, 91, '#D8D2C6')
def m_telefoane(b, p, m):
    f = b['g']; Z = '#E0CFA9'; hi, lo = max(p, key=lambda x: x['height'])['g'], min(p, key=lambda x: x['height'])['g']
    m.pune(lo, 0, 32, Z); m.pune(lo.buffer(-1, join_style='mitre'), 32, 32.4, '#A79A80', 'acoperis'); m.pune(hi, 0, 38, Z)
    c = hi.centroid; t = hi.buffer(-3.4, join_style='mitre'); m.pune(t, 38, 45, Z); m.pune(t.buffer(-3, join_style='mitre'), 45, 50, Z); m.pune(t.buffer(-6, join_style='mitre'), 50, 53, '#B7A582'); m.pune(cerc(c.x, c.y, .7, 8), 53, 66, '#C2402F', 'coloana')
def m_foisor(b, p, m):
    c = b['g'].centroid; x, y = c.x, c.y; O, B = '#E9C48C', '#A8683C'; C = lambda r, n=24: cerc(x, y, r, n)
    m.pune(C(8.4), 0, 2, '#C9A876').pune(C(7.8), 2, 11, O).pune(C(8.3), 11, 12, B, 'cornisa').pune(C(6.9), 12, 27, O).pune(C(7.3), 19.4, 20.2, B, 'cornisa').pune(C(7.4), 27, 27.9, B, 'cornisa').pune(C(8.7), 27.9, 28.8, '#F4DDB4', 'cornisa')
    for i in range(16): u = 2*math.pi*i/16; m.pune(cerc(x+8.1*math.cos(u), y+8.1*math.sin(u), .34, 8), 28.8, 33, '#F9EBCB', 'coloana')
    m.pune(C(5.9), 28.8, 33, O).pune(C(8.7), 33, 34.2, '#F4DDB4', 'cornisa').pune(C(6.6), 34.2, 36.2, O); m.cupola(C(5.6), 36.2, 3, '#7A4B38'); m.pune(C(1.5, 10), 39, 41.6, O); m.con(C(1.9, 10), 41.6, 2.6, '#7A4B38', 3)
def m_tnb(b, p, m):
    f = b['g']; W, D = '#F6F2EA', '#4D6374'; fata = f.intersection(box(0, 90, 175, 192)); spate = f.difference(fata.buffer(.01))
    m.pune(fata.buffer(-3, join_style='mitre'), 0, 17, D, 'geam'); q = fata.buffer(-1.2, join_style='mitre').exterior; n = int(q.length/6)
    for i in range(n): z = q.interpolate(i*q.length/n); m.pune(cerc(z.x, z.y, .85, 8), 0, 17, W, 'coloana')
    m.pune(fata.buffer(1.5), 17, 22, W); m.pune(fata.buffer(-1), 22, 22.4, '#C9CDD0', 'acoperis'); m.pune(spate, 0, 24, '#E8E3D8'); m.pune(spate.buffer(-1, join_style='mitre'), 24, 24.4, '#C9CDD0', 'acoperis')
    m.pune(drept(112, 163, 42, 34, -20), 22, 37, W); m.pune(drept(112, 163, 40, 32, -20), 37, 37.4, '#C9CDD0', 'acoperis')
def turn(m, x, y, r, z0, z1, h, zid, acop, varf=True):
    m.pune(cerc(x, y, r), z0, z1, zid).pune(cerc(x, y, r+.6), z1, z1+.9, zid, 'cornisa'); m.cupola(cerc(x, y, r), z1+.9, h, acop)
    if varf: m.pune(cerc(x, y, r*.24, 10), z1+.9+h-.3, z1+h+2.4, zid, 'coloana'); m.con(cerc(x, y, r*.3, 10), z1+h+2.4, 2.4, acop, 3)
def m_bcu(b, p, m): m.palat(b['g'], 19, '#EFE1C1', ARDEZIE, 6, 4); turn(m, -423, 511, 6.2, 0, 23, 6.5, '#EFE1C1', ARDEZIE); turn(m, -407, 474, 6.6, 0, 23, 6.8, '#EFE1C1', ARDEZIE)
def m_cercul(b, p, m):
    m.palat(b['g'], 20, '#EDE0C4', ARDEZIE, 5.5, 3.6)
    for y in (0, -46): turn(m, -430, y, 6, 0, 21, 6, '#EDE0C4', ARDEZIE)
    m.coloane((-396.6, -36), (-396, -10), 8, .8, 6, 17, '#FBF4E2')
def m_opera(b, p, m):
    f = b['g']; Z = '#EFE0BE'; R = '#93887A'; m.palat(f, 15, Z, R, 3.2, fel='ape'); x, y = -1827, 98; m.palat(drept(x, y, 44, 30, -4), 27, Z, R, 4, fel='ape', z0=15)
    q = f.buffer(4, join_style='mitre').intersection(box(-1857, 18, -1800, 29.4)); m.pune(q, 0, 1.4, '#D9CAA5'); m.coloane((-1850, 24.2), (-1806, 21), 8, 1.15, 1.4, 13, '#FBF4E2'); m.pune(q, 13, 15.4, Z, 'cornisa'); m.doua_ape(q, 15.4, 4.4, R)
def m_circ(b, p, m):
    c = b['g'].centroid; N = 16
    def petale(r, a, n=128): return Polygon([(c.x+(r+a*math.cos(N*u))*math.cos(u), c.y+(r+a*math.cos(N*u))*math.sin(u)) for u in (2*math.pi*i/n for i in range(n))])
    m.pune(cerc(c.x, c.y, 33, 40), 0, 1.4, '#CFC7B6').pune(cerc(c.x, c.y, 27.5, 40), 1.4, 7.4, '#5B8AA3', 'geam')
    for i in range(N): u = 2*math.pi*i/N; m.pune(cerc(c.x+30.5*math.cos(u), c.y+30.5*math.sin(u), .8, 8), 1.4, 7.4, '#FFFFFF', 'coloana')
    m.scara(7.4, 12, '#F3EEE3', lambda t: petale(32*(1-t**1.7)+2.5, 2.6*(1-t)), 7); m.pune(cerc(c.x, c.y, 5), 19, 21, '#D9472B')
def m_bibnat(b, p, m):
    f = b['g']; Z = '#EADFC9'; m.pune(f.buffer(-2, join_style='mitre'), 0, 24, '#6C8798', 'geam'); q = f.buffer(-.8, join_style='mitre').exterior; n = int(q.length/5.2)
    for i in range(n): z = q.interpolate(i*q.length/n); m.pune(cerc(z.x, z.y, .8, 8), 0, 24, Z, 'coloana')
    m.pune(f.buffer(.6, join_style='mitre'), 24, 28, Z); m.pune(f.buffer(-7, join_style='mitre'), 28, 33, '#6C8798', 'geam'); m.pune(f.buffer(-5.6, join_style='mitre'), 33, 34.6, Z)
def m_justitie(b, p, m):
    f = b['g']; m.palat(f, 19, '#E9D9B6', ARDEZIE, 5, 3.2); x, y, L, l, u = axa(f)
    for t in (-.43, -.16, .16, .43): m.palat(drept(x+t*L*math.cos(math.radians(u))-28*math.sin(math.radians(u))*-1, y+t*L*math.sin(math.radians(u))-28*math.cos(math.radians(u)), 15, 12, u).intersection(f.buffer(2)), 23, '#F1E4C6', ARDEZIE, 6, 3.4, z0=18)
def m_taran(b, p, m):
    f = b['g']; m.palat(f, 13, '#C4694A', '#A2472F', 5, fel='ape'); m.pune(f.buffer(.35, join_style='mitre'), 0, 4, '#E9D8B4'); q = f.exterior; k = f.minimum_rotated_rectangle.exterior.coords
    x, y = (k[1][0]+k[2][0])/2, (k[1][1]+k[2][1])/2; c = f.centroid; x, y = x+(c.x-x)*.13, y+(c.y-y)*.13; u = axa(f)[4]; m.palat(drept(x, y, 11, 11, u), 25, '#C4694A', '#A2472F', 7, fel='ape'); m.pune(drept(x, y, 11.6, 11.6, u), 19, 20, '#E9D8B4', 'cornisa')
def m_manuc(b, p, m):
    f = b['g']; T = '#A4492F'; m.pune(f.buffer(-1.6, join_style='mitre'), 0, 7.4, '#F7EEDC'); q = f.interiors[0]; n = int(q.length/3.2)
    for i in range(n): z = q.interpolate(i*q.length/n); m.pune(cerc(z.x, z.y, .3, 8), 0, 7.2, '#6B3F28', 'coloana')
    m.pune(f.buffer(.2, join_style='mitre'), 3.6, 4.1, '#6B3F28', 'cornisa'); m.scara(7.2, 5.4, T, lambda t: f.buffer(1.2-t*8.4, join_style='mitre'), 4)
def m_arena(b, p, m):
    f = b['g']; e = Polygon(f.exterior); i = Polygon(f.interiors[0]); W = '#F1F1EE'; k = lambda t: e.buffer(-6-t*36)
    m.pune(i.buffer(2), 0, .4, '#5E9B4B', 'acoperis'); c = i.centroid; m.pune(drept(c.x, c.y, 66, 103, 0), .4, .7, '#79B85F', 'acoperis')
    for j, col in enumerate(['#2B5FC0', '#2B5FC0', '#2B5FC0', '#F2C230', '#F2C230', '#D43B2C']): m.pune(e.buffer(-8-j*5.4).difference(i.buffer(1)), 0, 24-j*3.9, col, 'acoperis')
    m.pune(e.buffer(-1.4).difference(e.buffer(-9)), 0, 26, '#C9D2D8'); n = 48; q = e.buffer(-1).exterior
    for j in range(n): z = q.interpolate(j*q.length/n); m.pune(cerc(z.x, z.y, 1.5, 6), 0, 36, W, 'coloana')
    m.pune(e.difference(e.buffer(-9)), 26, 29, W); m.pune(e.buffer(1).difference(e.buffer(-33)), 36, 39, W, 'acoperis')
def m_enescu(b, p, m): m.palat(b['g'], 14, '#F1E5CC', ARDEZIE, 5.5, 3.4); c = b['g'].centroid; turn(m, c.x, c.y, 5, 14, 19, 4.5, '#F1E5CC', ARDEZIE)
def m_univ(b, p, m): m.palat(b['g'], 19, '#E6D9BD', '#7C858C', 5, 4)
def m_cotroceni(b, p, m): m.palat(b['g'], 13, '#F6EEDD', '#A2523A', 5.5, fel='ape')
def m_gara(b, p, m):
    f = b['g']; Z = '#EADCBD'; m.parti([dict(x, height=x['height'] or 11) for x in p], Z, '#8D8478', col='#FBF4E2'); m.pune(f, 0, 9, Z); m.pune(f.buffer(-1, join_style='mitre'), 9, 9.4, '#9C9488', 'acoperis')
    h = max((x for x in p if x['height']), key=lambda x: x['height'])['g']; x, y, L, l, u = axa(h); m.doua_ape(h, 18, 3.4, '#8D8478')
    q = h.minimum_rotated_rectangle.exterior.coords; d = sorted(((q[i], q[i+1]) for i in range(4)), key=lambda e: -(e[0][0]+e[1][0]-e[0][1]-e[1][1])); a, z = np.array(d[0][0]), np.array(d[0][1]); w = (a+z)/2-np.array([x, y]); w = w/np.hypot(*w)*3; m.coloane(a+w, z+w, 8, .95, 0, 14, '#FBF4E2'); m.pune(Polygon([a, z, z+w*1.5, a+w*1.5]), 14, 17, Z, 'cornisa')
def m_sutu(b, p, m): m.palat(b['g'], 12, '#F3E3C0', '#8C5743', 4, fel='ape')
def m_renastere(b, p, m):
    x, y = b['xy']; m.pune(cerc(x, y, 9, 32), 0, .8, '#CFC7B6'); m.scara(.8, 27, '#FBF8F1', lambda t: drept(x, y, 3.4*(1-t)+.25, 3.4*(1-t)+.25, 20), 9)
    for i in range(3): m.pune(cerc(x, y, 2.2+(.5 if i == 1 else 0), 14), 16+i*.9, 16.9+i*.9, '#4A4038', 'coloana')

def m_presei(b, p, m):
    Z = '#EDE3CC'; f = b['g']; t = max((x for x in p if x['height']), key=lambda x: x['height']); q = t['g'].centroid; m.pune(f, 0, 9, Z)
    m.parti([dict(x, height=x['height'] or 12) for x in p if x is not t], Z, '#9A9488', alt=lambda x, g, c, H: ('#F6EFDC', '#8A9298') if g.area < 150 else None)
    c = lambda r, n=16: cerc(q.x, q.y, r, n)
    m.pune(c(4.6), 70, 76, '#F6EFDC').pune(c(5.2), 76, 76.8, Z, 'cornisa'); m.con(c(4.2), 76.8, 14, '#C9A24A', 6); m.pune(c(.5, 8), 88, 104, '#C2402F', 'coloana')
def m_romexpo(b, p, m):
    c = b['g'].centroid; C = lambda r, n=48: cerc(c.x, c.y, r, n); A = '#C9D3DA'; m.pune(C(61), 0, 1.2, '#CFC7B6').pune(C(57), 1.2, 12, '#5F8296', 'geam')
    for i in range(36): u = 2*math.pi*i/36; m.pune(cerc(c.x+59.4*math.cos(u), c.y+59.4*math.sin(u), 1.1, 8), 1.2, 12.5, '#FFFFFF', 'coloana')
    m.pune(C(62.5), 12.5, 15.5, '#F4F2EC', 'cornisa'); m.scara(15.5, 5, '#E3E6E6', lambda t: C(61-13*t), 3); m.pune(C(47), 20.5, 22.5, '#5F8296', 'geam'); m.cupola(C(48), 22.5, 12, A, 8); m.pune(C(8, 20), 34, 37, '#F4F2EC', 'cornisa')
def m_mogosoaia(b, p, m):
    f = b['g']; m.palat(f, 11, '#CB7550', '#8A5138', 5.5, fel='ape'); m.pune(f.buffer(.4, join_style='mitre'), 5.2, 5.9, '#F3E4C6', 'cornisa'); x, y, L, l, u = axa(f); a = math.radians(u); v = np.array([-math.sin(a), math.cos(a)]); v = v*(1 if v[0] < 0 else -1)
    k = np.array([x, y])+v*(l/2-2.5); m.palat(drept(*k, 16, 7, u), 12, '#D98A62', '#8A5138', 4, fel='ape'); w = np.array([math.cos(a), math.sin(a)])*7; e = k+v*4.4; m.coloane(e-w, e+w, 6, .55, 5.9, 10.6, '#F7EAD0')
def m_baneasa(b, p, m): m.parti(p, '#F1EBDD', '#A9B2B6', alt=lambda x, g, c, H: ('#F8F4EA', '#7F97A6') if x['roof_shape'] == 'dome' or 1000 < g.area < 1200 else None)

# ------------------------------------------------------------------ lista: cheie, id clădire, nume, ce e, model, spre ce azimut privește fața, rang (1 = se vede primul)
MON, MUZ, BIS, PAR = 'mo', 'mz', 'bi', 'pr'
LISTA = [
    ('parlament', '1bd340e1', 'Palatul Parlamentului', MON, m_parlament, 95, 1, 'Una dintre cele mai mari clădiri din lume, începută în 1984.'),
    ('ateneu', '1ab437b1', 'Ateneul Român', MON, m_ateneu, 240, 1, 'Sală de concerte din 1888, casa Filarmonicii „George Enescu”.'),
    ('arc', '81fc717d 64e8b2c5', 'Arcul de Triumf', MON, m_arc, 192, 1, 'Arc din piatră inaugurat în 1936, înalt de 27 m.'),
    ('catedrala', '368ccdcb', 'Catedrala Națională', BIS, m_catedrala, 232, 1, 'Catedrala Mântuirii Neamului, înaltă de 127 m.'),
    ('hotel', '08961c2a', 'Grand Hotel Bucharest', MON, m_hotel, 110, 3, 'Fostul Intercontinental, deschis în 1971 la Universitate.'),
    ('cec', 'c5d3da1a', 'Palatul CEC', MON, m_cec, 108, 1, 'Palat din 1900, cu cupolă din sticlă și metal.'),
    ('foisor', '364fe7cc', 'Foișorul de Foc', MUZ, m_foisor, 200, 1, 'Turn de pompieri de la 1890, azi muzeul pompierilor.'),
    ('tnb', '0bf3bae5', 'Teatrul Național', MON, m_tnb, 205, 2, 'Poartă numele dramaturgului Ion Luca Caragiale.'),
    ('arena', '8655ec0d', 'Arena Națională', MON, m_arena, 200, 1, 'Stadion din 2011, cu peste 55.000 de locuri.'),
    ('gara', '5c0fbefc', 'Gara de Nord', MON, m_gara, 140, 1, 'Cea mai mare gară din țară, deschisă în 1872.'),
    ('victoria', '5cfad9f7', 'Palatul Victoria', MON, m_victoria, 268, 2, 'Sediul Guvernului României.'),
    ('regal', 'f3a6cdd7', 'Muzeul Național de Artă', MUZ, m_regal, 108, 2, 'Fostul Palat Regal, în Piața Revoluției.'),
    ('bcu', 'c9f74267', 'Biblioteca Centrală Universitară', MON, m_bcu, 272, 3, 'Palatul Fundației Carol I, deschis în 1895.'),
    ('cercul', '670c018c', 'Cercul Militar Național', MON, m_cercul, 112, 2, 'Palatul armatei, la colț cu Calea Victoriei.'),
    ('telefoane', '4d327146', 'Palatul Telefoanelor', MON, m_telefoane, 108, 3, 'Primul zgârie-nori al orașului, din anii 1930.'),
    ('kretulescu', '84d8a0df', 'Biserica Kretzulescu', BIS, m_kretulescu, 245, 3, 'Biserică din cărămidă, terminată în 1722.'),
    ('stavropoleos', '324f0046', 'Biserica Stavropoleos', BIS, m_stavropoleos, 242, 2, 'Biserică din 1724, în stil brâncovenesc.'),
    ('patriarhia', '2f9f687f', 'Catedrala Patriarhală', BIS, m_patriarhia, 242, 1, 'Catedrală din 1658, pe Dealul Mitropoliei.'),
    ('antim', 'e61a731d', 'Mănăstirea Antim', BIS, m_antim, 245, 3, 'Mănăstire din 1715, ridicată de Antim Ivireanul.'),
    ('gheorghe', 'fdf939d8', 'Biserica Sfântul Gheorghe Nou', BIS, m_gheorghe, 245, 3, 'În fața ei e kilometrul zero al României.'),
    ('manuc', 'fb4d6683', 'Hanul lui Manuc', MON, m_manuc, 200, 2, 'Han din 1808, cu curte interioară și cerdac din lemn.'),
    ('justitie', '47771fc5', 'Palatul de Justiție', MON, m_justitie, 22, 3, 'Palat din 1895, pe malul Dâmboviței.'),
    ('bnr', '67ccf6bc', 'Palatul Băncii Naționale', MUZ, m_bnr, 205, 3, 'Palatul vechi al BNR, din 1890, cu muzeul băncii.'),
    ('sala', '2667bb19', 'Sala Palatului', MON, m_sala, 250, 3, 'Sală de concerte și spectacole din 1960.'),
    ('opera', 'a1e9154b', 'Opera Națională', MON, m_opera, 200, 2, 'Opera Națională, în clădirea din 1953.'),
    ('circ', 'a50453a1', 'Circul Metropolitan', MON, m_circ, 200, 2, 'Circul din anii ’60, cu acoperișul ca o floare.'),
    ('biblioteca', '59020d1e', 'Biblioteca Națională', MON, m_bibnat, 205, 3, 'Biblioteca Națională a României, lângă Dâmbovița.'),
    ('antipa', '6be84c6d', 'Muzeul Antipa', MUZ, m_antipa, 95, 1, 'Muzeul de istorie naturală, în clădirea din 1908.'),
    ('taran', '4c9ed5f9', 'Muzeul Țăranului Român', MUZ, m_taran, 22, 2, 'Muzeul european al anului 1996, în stil neoromânesc.'),
    ('enescu', '94d3eec9', 'Muzeul „George Enescu”', MUZ, m_enescu, 250, 3, 'Palatul Cantacuzino, păzit de doi lei la intrare.'),
    ('sutu', None, 'Palatul Suțu', MUZ, m_sutu, 110, 3, 'Muzeul Municipiului București, la Universitate.'),
    ('cotroceni', None, 'Palatul Cotroceni', MUZ, m_cotroceni, 112, 1, 'Reședința președintelui României, cu muzeu.'),
    ('universitate', '2e4359ac', 'Universitatea din București', MON, m_univ, 190, 3, 'Înființată în 1864, în centrul orașului.'),
    ('eroi', '0832b43d', 'Memorialul Eroilor Neamului', MON, m_mausoleu, 0, 2, 'Fostul Mausoleu din Parcul Carol, din 1963.'),
    ('presei', 'b1973d89', 'Casa Presei Libere', MON, m_presei, 200, 1, 'Ridicată în anii ’50, înaltă de 104 m cu tot cu antenă.'),
    ('romexpo', '9b3c072e', 'Romexpo', MON, m_romexpo, 200, 2, 'Centrul de expoziții al orașului, cu cupolă din anii ’60.'),
    ('mogosoaia', 'e4bf181d', 'Palatul Mogoșoaia', MUZ, m_mogosoaia, 250, 1, 'Palat brâncovenesc din 1702, pe malul lacului.'),
    ('baneasa', '017e79b1', 'Aeroportul Băneasa', MON, m_baneasa, 200, 2, 'Aerogară rotundă, de la mijlocul secolului trecut.'),
    ('renastere', (26.09705, 44.43868), 'Memorialul Renașterii', MON, m_renastere, 200, 3, 'În amintirea celor căzuți la Revoluția din 1989.'),
]
LOCURI = [  # locuri fără clădire: cheie, lon, lat, nume, ce e, poza, rang, text
    ('satului', 26.07715, 44.47125, 'Muzeul Satului', MUZ, 'sat', 1, 'Case țărănești aduse din toată țara, din 1936.'),
    ('cismigiu', 26.0905, 44.4371, 'Grădina Cișmigiu', PAR, 'parc-lac', 1, 'Cea mai veche grădină publică din oraș, cu lac și bărci.'),
    ('herastrau', 26.08192, 44.47018, 'Parcul Herăstrău', PAR, 'parc-lac', 1, 'Parcul Regele Mihai I, în jurul lacului Herăstrău.'),
    ('carol', 26.0957, 44.4146, 'Parcul Carol', PAR, 'parc', 2, 'Amenajat pentru marea expoziție din 1906.'),
    ('tineretului', 26.1090, 44.4060, 'Parcul Tineretului', PAR, 'parc-lac', 2, 'Alei largi, lac și Sala Polivalentă.'),
    ('ior', 26.1562, 44.4236, 'Parcul IOR', PAR, 'parc-lac', 2, 'Parcul Alexandru Ioan Cuza, din Titan, cu lac.'),
    ('botanica', 26.06456, 44.43728, 'Grădina Botanică', PAR, 'parc', 2, 'Grădina Botanică „Dimitrie Brândză”, cu sere și muzeu.'),
    ('vacaresti', 26.1330, 44.4000, 'Parcul Natural Văcărești', PAR, 'parc-lac', 2, 'O deltă sălbatică între blocuri, cu păsări și lacuri.'),
    ('macca', 26.09815, 44.43345, 'Pasajul Macca-Villacrosse', MON, 'macca', 3, 'Pasaj acoperit cu sticlă galbenă, din 1891.'),
    ('zoo', 26.10418, 44.51689, 'Grădina Zoologică', PAR, 'zoo', 1, 'Grădina Zoologică din București, lângă Pădurea Băneasa.'),
    ('aviatie', 26.1098, 44.4772, 'Muzeul Aviației', MUZ, 'avion', 2, 'Avioane și elicoptere pe care le vezi de aproape.'),
    ('morii', 26.0290, 44.4555, 'Lacul Morii', PAR, 'parc-lac', 1, 'Cel mai mare lac din oraș, pe Dâmbovița, lângă Crângași.'),
    ('taberei', 26.0315, 44.4203, 'Parcul Drumul Taberei', PAR, 'parc-lac', 2, 'Parcul cu lac din mijlocul cartierului.'),
    ('bazilescu', 26.03426, 44.48827, 'Parcul Bazilescu', PAR, 'parc', 3, 'Parcul din Bucureștii Noi, cu alei umbroase.'),
    ('plumbuita', 26.13496, 44.46894, 'Parcul Plumbuita', PAR, 'parc-lac', 3, 'Parc pe malul lacului, lângă Mănăstirea Plumbuita.'),
    ('padurea', 26.0880, 44.5215, 'Pădurea Băneasa', PAR, 'parc', 2, 'Pădurea de la marginea de nord a orașului.'),
    ('bellu', 26.0985, 44.4049, 'Cimitirul Bellu', MON, 'bellu', 3, 'Aici sunt mormintele lui Mihai Eminescu și I. L. Caragiale.'),
]
PALATE = 'parlament cec victoria regal bcu cercul telefoane justitie bnr opera antipa taran enescu sutu cotroceni universitate gara catedrala sala'.split()
# spre ce azimut e intrarea, unde nu e în fața din poză
# malul lacului și marginea pădurii pe unde se intră
INTRARI = dict(morii=[(26.0393, 44.4492), (26.0398, 44.4540), (26.0366, 44.4590), (26.0302, 44.4610)], padurea=[(26.0866, 44.5168), (26.0870, 44.5205), (26.0893, 44.5148)], aviatie=[(26.1078, 44.4757)])
INTRARE = dict(presei=200, romexpo=60, mogosoaia=95, baneasa=250, parlament=90, catedrala=180, arena=250, gara=90, cotroceni=270, victoria=250, regal=95, tnb=225, biblioteca=0, justitie=5, antipa=100, taran=75, opera=184, universitate=180, sala=245, hotel=225)
POZA = dict(presei=(1.1,), romexpo=(1.5,), mogosoaia=(1.25,), baneasa=(1.6,), parlament=(1.55,), gara=(1.5, 62), justitie=(1.45,), universitate=(1.4, 46), manuc=(1.45,), opera=(1.35,), cotroceni=(1.6,), antipa=(1.35,), taran=(1.3,), regal=(1.45, 60), bcu=(1.2,), cercul=(1.2,), sala=(1.25,), biblioteca=(1.25,), bnr=(1.3,), arena=(1.35,), tnb=(1.15,), victoria=(1.1,))
# numele care orientează: cartiere și piețe (lon, lat, nume, k: 1 cartier, 2 piață)
ZONE = [(26.1008, 44.4316, 'Centrul Vechi', 1), (26.0640, 44.4330, 'Cotroceni', 1), (26.0985, 44.4530, 'Dorobanți', 1), (26.1010, 44.4625, 'Floreasca', 1), (26.1290, 44.4500, 'Obor', 1), (26.1400, 44.4170, 'Vitan', 1),
        (26.1560, 44.4200, 'Titan', 1), (26.0330, 44.4210, 'Drumul Taberei', 1), (26.0180, 44.4340, 'Militari', 1), (26.0430, 44.4540, 'Crângași', 1), (26.0400, 44.4640, 'Giulești', 1), (26.0700, 44.4130, 'Rahova', 1), (26.0780, 44.4030, 'Ferentari', 1),
        (26.1210, 44.4610, 'Tei', 1), (26.1480, 44.4690, 'Colentina', 1), (26.1700, 44.4470, 'Pantelimon', 1), (26.1320, 44.4290, 'Dristor', 1), (26.0690, 44.4640, 'Domenii', 1), (26.0660, 44.4500, 'Grivița', 1), (26.1060, 44.4130, 'Tineretului', 1),
        (26.1025, 44.4274, 'Piața Unirii', 2), (26.0866, 44.4523, 'Piața Victoriei', 2), (26.0971, 44.4467, 'Piața Romană', 2), (26.1020, 44.4351, 'Piața Universității', 2), (26.0971, 44.4391, 'Piața Revoluției', 2),
        (26.0790, 44.4990, 'Băneasa', 1), (26.0985, 44.4815, 'Aviației', 1), (26.1160, 44.4830, 'Pipera', 1), (26.1190, 44.3890, 'Berceni', 1), (26.1310, 44.3750, 'Apărătorii Patriei', 1), (26.0940, 44.3880, 'Giurgiului', 1), (26.0350, 44.4100, 'Ghencea', 1), (26.1800, 44.4120, 'Titanul Nou', 1), (26.2050, 44.4060, 'Pallady', 1), (26.2040, 44.4290, '23 August', 1), (26.1530, 44.4600, 'Fundeni', 1), (26.1510, 44.4780, 'Andronache', 1), (26.0330, 44.4930, 'Bucureștii Noi', 1), (26.0510, 44.4800, 'Pajura', 1), (26.0490, 44.4910, 'Dămăroaia', 1), (26.0220, 44.5130, 'Străulești', 1), (26.0050, 44.4700, 'Giulești-Sârbi', 1), (26.1080, 44.4980, 'Henri Coandă', 1), (26.1420, 44.4410, 'Vatra Luminoasă', 1), (26.1240, 44.4000, 'Văcărești', 1), (26.0910, 44.4665, 'Primăverii', 1), (26.1770, 44.4270, 'Balta Albă', 1), (26.1800, 44.4900, 'Voluntari', 1), (26.1700, 44.3800, 'Popești-Leordeni', 1), (25.9900, 44.4550, 'Chiajna', 1), (25.9770, 44.3710, 'Bragadiru', 1), (26.0300, 44.3490, 'Măgurele', 1), (26.0780, 44.3340, 'Jilava', 1), (26.0010, 44.5330, 'Mogoșoaia', 1), (25.9780, 44.5060, 'Chitila', 1), (26.0720, 44.5440, 'Otopeni', 1), (26.1840, 44.4600, 'Dobroești', 1), (26.2130, 44.4500, 'Orașul Pantelimon', 1), (26.0800, 44.3720, 'Progresul', 1), (26.0310, 44.3870, 'Antiaeriană', 1), (25.9820, 44.4290, 'Militari Vest', 1)]

# ------------------------------------------------------------------ miniaturi fără clădire: categoriile și parcurile. Fața e spre sud (y mic)
def bila(m, x, y, z, r, c, n=5, turtit=1):
    n = round(n*m.fin)
    for i in range(n): t = -1+2*(i+.5)/n; m.pune(cerc(x, y, r*math.sqrt(1-t*t), 18), z+r*turtit*(-1+2*i/n), z+r*turtit*(-1+2*(i+1)/n), c, 'acoperis')
def copac(m, x, y, r=2.6, c='#6FA653', h=2.2): m.pune(cerc(x, y, .38, 8), 0, h+.8, '#8A6242', 'coloana'); bila(m, x, y, h+r*.9, r, c, turtit=1.05)
def fata_(m, pts, y0, y1, c): m.p.append((Polygon(pts), y0, y1, c, 'culcat'))            # contur în picioare (x, z), gros de la y0 la y1
def rot_(x, y, w, h, r): return box(x-w/2+r, y-h/2+r, x+w/2-r, y+h/2-r).buffer(r)
def c_rest(m):
    R, W = '#E8452A', '#FFF6E6'; m.pune(cerc(0, 0, 6.6, 40), 0, .35, '#E9DDC6'); m.pune(cerc(0, 0, .22, 10), .3, 9.6, '#F7F1E4', 'coloana'); m.pune(cerc(0, 0, 2.5, 32), 2.9, 3.25, '#FFFFFF'); m.pune(cerc(0, 0, 1, 16), .3, .6, '#B9AE98')
    n = round(6*m.fin)
    for k in range(8):
        w = Polygon([(0, 0)]+[(5.9*math.cos(math.pi*(k+i/6)/4), 5.9*math.sin(math.pi*(k+i/6)/4)) for i in range(7)])
        for i in range(n): m.pune(scale(w, 1-i/n, 1-i/n, origin=(0, 0)), 7+2.6*i/n-.5*(i == 0), 7+2.6*(i+1)/n, R if k % 2 else W, 'acoperis')
    bila(m, 0, 0, 9.9, .42, R)
    for u in (205, 300, 60):
        x, y = 4.1*math.cos(math.radians(u)), 4.1*math.sin(math.radians(u)); m.pune(cerc(x, y, .3, 8), .3, 1.7, '#8A6242', 'coloana'); m.pune(cerc(x, y, 1.15, 20), 1.7, 2.1, R)
    m.pune(cerc(-1, -.7, .75, 18), 3.25, 3.4, '#F2C230'); m.pune(cerc(1, -.4, .38, 12), 3.25, 4.1, '#7FB4C6')
def c_mag(m):
    A, W, Z = '#F5A300', '#FFF8EA', '#F6E7C8'; m.pune(box(-6.6, -6.2, 6.6, 4.4), 0, .4, '#E3D7C0'); m.pune(box(-5.8, -3, 5.8, 4), .4, 8.6, Z); m.pune(box(-6.2, -3.4, 6.2, 4.4), 8.6, 9.3, W, 'cornisa'); m.pune(box(-5.4, -2.6, 5.4, 3.6), 9.3, 9.6, '#C98A3A', 'acoperis')
    fata_(m, [(-5.1, 1.4), (1.3, 1.4), (1.3, 5.1), (-5.1, 5.1)], -3.1, -2.9, '#6FA9C4'); fata_(m, [(2.1, .4), (4.8, .4), (4.8, 5.1), (2.1, 5.1)], -3.1, -2.9, '#8A4B2C'); n = round(5*m.fin)
    for k in range(10):
        x = -6+1.2*k
        for i in range(n): m.pune(box(x, -3-2.6*(1-i/n), x+1.2, -2.9), 5.3+1.7*i/n-.45*(i == 0), 5.3+1.7*(i+1)/n, A if k % 2 else W, 'acoperis')
    for k, c in enumerate(('#E8452A', '#7CB342', '#F2C230')):
        x = -4.2+2.05*k; m.pune(box(x-.9, -5.6, x+.9, -3.9), .4, 1.6, '#A9713F')
        for i in range(2):
            for j in range(3): bila(m, x-.55+.55*j, -5.2+.7*i, 1.72, .36, c, 3)
def c_tra(m):
    A, W = '#1433E6', '#FFFFFF'; m.pune(box(-3.6, -8.6, 3.6, 7.4), 0, .35, '#B9B2A4')
    for x in (-1.6, 1.6): m.pune(box(x-.18, -8.6, x+.18, 7.4), .35, .7, '#6E7480')
    c = rot_(0, -.6, 5.6, 14.4, 1.5); m.pune(c.buffer(-.35), .7, 1.3, '#2A2F3A'); m.pune(c, 1.3, 3.3, A); m.pune(c.buffer(.03), 3.3, 3.75, '#F5C400'); m.pune(c.buffer(-.14), 3.75, 6.1, '#223047', 'geam')
    for y in (-3.6, 0, 3.6): m.pune(box(-2.82, y-.35, 2.82, y+.35), 3.75, 6.1, W, 'coloana')
    m.pune(c.buffer(.02), 6.1, 7, W, 'cornisa'); m.scara(7, .7, '#DDE3EE', lambda t: c.buffer(-1.5*t), 3); m.pune(box(-1.5, -1, 1.5, 3.4), 7.5, 8.1, '#AEB7C6')
    for x in (-1.75, 1.75): fata_(m, [(x+.38*math.cos(i*math.pi/6), 2.35+.38*math.sin(i*math.pi/6)) for i in range(12)], -8, -7.6, '#FFE9A8')
def c_far(m):
    V, W = '#12A066', '#FFFFFF'; k = lambda r, e=0: [(-r-e, 5.8-3*r-e), (r+e, 5.8-3*r-e), (r+e, 5.8-r-e), (3*r+e, 5.8-r-e), (3*r+e, 5.8+r+e), (r+e, 5.8+r+e), (r+e, 5.8+3*r+e), (-r-e, 5.8+3*r+e), (-r-e, 5.8+r+e), (-3*r-e, 5.8+r+e), (-3*r-e, 5.8-r-e), (-r-e, 5.8-r-e)]
    m.pune(rot_(0, 0, 8.6, 5, 1.2), 0, .5, '#E3D7C0'); m.pune(rot_(0, 0, 3.4, 2.6, .6), .5, 1.2, '#CFD6DC'); fata_(m, k(1.62, .42), -1, 1, W); fata_(m, k(1.62), -1.35, -1, V); fata_(m, k(1.62), 1, 1.3, V)
def c_ban(m):
    Z, S = '#F3E9D4', '#E0D3B8'
    for i in range(3): m.pune(box(-6.4+i*.6, -4.6+i*.6, 6.4-i*.6, 4.4-i*.2), i*.5, i*.5+.5, S)
    m.pune(box(-4.6, -1.4, 4.6, 3.6), 1.5, 7, '#D9C9A6')
    for i in range(5): m.pune(cerc(-4.4+2.2*i, -2.7, .55, 14), 1.5, 7, '#FFFAF0', 'coloana')
    fata_(m, [(-1, 1.5), (1, 1.5), (1, 5), (-1, 5)], -1.5, -1.3, '#7A4B2C'); m.pune(box(-5.4, -3.5, 5.4, 3.9), 7, 7.9, Z, 'cornisa'); fata_(m, [(-5.7, 7.9), (5.7, 7.9), (0, 10.7)], -3.5, 3.9, '#5E7488'); fata_(m, [(-4.3, 8.1), (4.3, 8.1), (0, 10.1)], -3.62, -3.4, Z)
    fata_(m, [(.72*math.cos(i*math.pi/10), 8.85+.72*math.sin(i*math.pi/10)) for i in range(20)], -3.8, -3.6, AUR)
def c_ben(m):
    R, W = '#E8452A', '#FFFFFF'; m.pune(rot_(0, 0, 14, 9.4, .8), 0, .35, '#C9CDD3')
    for x in (-4.6, 4.6): m.pune(rot_(x, 1.6, .9, .9, .2), .35, 8, W, 'coloana')
    m.pune(rot_(0, .4, 13.2, 8.4, .7), 8, 8.5, W, 'cornisa'); m.pune(rot_(0, .4, 13.4, 8.6, .7), 8.5, 9.5, R, 'cornisa'); m.pune(rot_(0, .4, 12.6, 7.8, .6), 9.5, 9.7, '#F1F3F6', 'acoperis')
    m.pune(rot_(0, -.6, 4.6, 2.6, .5), .35, .8, '#E9EDF2'); m.pune(rot_(0, -.6, 2.7, 1.5, .35), .8, 5.2, R); m.pune(rot_(0, -.6, 2.8, 1.6, .35), 5.2, 6, W, 'cornisa'); fata_(m, [(-.9, 3.4), (.9, 3.4), (.9, 4.7), (-.9, 4.7)], -1.45, -1.3, '#223047'); m.pune(rot_(1.75, -.6, .5, .5, .12), 1.6, 4.2, '#2A2F3A', 'coloana')
def p_parc(m, lac=False):
    m.pune(cerc(0, 0, 10.4, 44), 0, .5, '#8DBE6C'); m.pune(cerc(0, 0, 9.8, 44), .5, .8, '#A5D07F', 'acoperis')
    if lac: m.pune(scale(cerc(0, 0, 1, 40), 5.4, 3.2).buffer(.45), .8, .95, '#EBDDB8', 'acoperis'); q = scale(cerc(0, 0, 1, 40), 5.4, 3.2); m.p[-1] = (translate(m.p[-1][0], 1.2, -4), *m.p[-1][1:]); m.pune(translate(q, 1.2, -4), .95, 1.05, '#5DB7DC', 'acoperis'); m.pune(scale(cerc(2.4, -4.3, 1, 20), 1.1, .45), 1.05, 1.5, '#FFFFFF', 'cornisa'); m.pune(cerc(2.4, -4.3, .1, 6), 1.5, 3.3, '#8A6242', 'coloana')
    else: m.pune(LineStringBuf([(-9, -4.5), (-2, -2.5), (2, -4.5), (8, -6)], .9).intersection(cerc(0, 0, 9.8, 44)), .8, .95, '#F1E4C4', 'acoperis')
    for x, y, r, c in ((-5.6, 1.6, 2.7, '#5E9A4A'), (-1.2, 5, 3.1, '#6FAE55'), (4.6, 3.4, 2.8, '#82BC62'), (-6.4, -3.6, 1.9, '#7DB95F'), *(() if lac else ((3, -1.4, 2, '#5E9A4A'),))): copac(m, x, y, r, c)
def LineStringBuf(p, w): return shapely.LineString(p).buffer(w)
def p_sat(m):
    m.pune(cerc(0, 0, 9.6, 44), 0, .5, '#8DBE6C'); m.pune(cerc(0, 0, 9, 44), .5, .8, '#A5D07F', 'acoperis'); m.pune(box(-5, -2.2, 4.4, 3.6), .8, 1.7, '#B9A88A'); m.pune(box(-4.7, -.9, 4.1, 3.3), 1.7, 5, '#FFFFFF')
    fata_(m, [(-1.1, 1.7), (.5, 1.7), (.5, 4.5), (-1.1, 4.5)], -1, -.85, '#7A4B2C')
    for x in (-3.2, 2.2): fata_(m, [(x-.6, 2.6), (x+.6, 2.6), (x+.6, 4), (x-.6, 4)], -1, -.85, '#2F6FB5')
    for i in range(6): m.pune(box(-4.9+1.78*i, -2.1, -4.62+1.78*i, -1.82), 1.7, 5, '#7A4B2C', 'coloana')
    m.patru_ape(box(-6, -3.2, 5.4, 4.5), 5, 4.6, '#B98A4E', 6); copac(m, 6.4, -2.6, 1.7, '#6FAE55', 1.6); copac(m, -6.9, 1.6, 1.8, '#5E9A4A', 1.6)
def p_macca(m):
    Z = '#EBD9AE'; m.pune(box(-7, -6.4, 7, 6.4), 0, .5, '#D9CBAA'); n = round(6*m.fin)
    for s in (-1, 1): m.palat(box(min(2.4*s, 6.6*s), -6, max(2.4*s, 6.6*s), 6), 7.4, Z, ARDEZIE, 2, 1.6)
    for i in range(n): t = (i+.5)/n; w = 2.6*math.sqrt(1-t*t); m.pune(box(-w, -6.1, w, 6.1), 6.4+2.7*i/n, 6.4+2.7*(i+1)/n, '#F6C445' if i % 6 else '#8A6A2A', 'acoperis')
    fata_(m, [(-2.4, 6.2), (2.4, 6.2), (2.4, 7.4), (-2.4, 7.4)], -6.35, -6.1, '#8A6A2A')
def p_bellu(m):
    m.pune(rot_(0, 0, 9, 9, .6), 0, .5, '#A5D07F'); m.pune(box(-2, -2, 2, 2), .5, 1.5, '#D9D3C6'); m.pune(box(-1.5, -1.5, 1.5, 1.5), 1.5, 3.4, '#F1EDE3'); m.pune(box(-1.8, -1.8, 1.8, 1.8), 3.4, 3.8, '#FFFFFF', 'cornisa')
    fata_(m, [(-.4, 3.8), (.4, 3.8), (.4, 6.8), (1.7, 6.8), (1.7, 7.6), (.4, 7.6), (.4, 9), (-.4, 9), (-.4, 7.6), (-1.7, 7.6), (-1.7, 6.8), (-.4, 6.8)], -.35, .35, '#F6F3EC'); copac(m, 3, 2.8, 1.3, '#4F8A45', 1.8); copac(m, -3.1, 2.4, 1.5, '#5E9A4A', 1.8); bila(m, -2.6, -3, .9, .55, '#E8452A', 3); bila(m, 2.6, -3.1, .9, .5, '#F2C230', 3)
def p_avion(m):
    W, A, R = '#F4F6F8', '#1E56B0', '#E8452A'; m.pune(rot_(0, 0, 17, 13, 2), 0, .4, '#B9C0C6'); m.pune(LineStringBuf([(-7, 0), (7, 0)], .16), .4, .5, '#FFFFFF', 'acoperis')
    for x, y in ((0, -5), (-1.5, 1.2), (1.5, 1.2)): m.pune(cerc(x, y, .28, 8), .4, 2.6, '#6E7480', 'coloana')
    n = round(6*m.fin); L = [(-6.6, .25), (-5.6, .8), (-3.5, 1.15), (2, 1.15), (5, .7), (6.8, .3)]                 # nasul spre sud
    for i in range(n):
        t = -1+2*(i+.5)/n; k = math.sqrt(1-t*t); m.pune(Polygon([(w*k, y) for y, w in L]+[(-w*k, y) for y, w in reversed(L)]), 3.6+1.15*(-1+2*i/n), 3.6+1.15*(-1+2*(i+1)/n), W if t > -.25 else A, 'acoperis')
    m.pune(Polygon([(0, -2.4), (8, 1.6), (8, 2.9), (0, 1.6), (-8, 2.9), (-8, 1.6)]), 3.2, 3.55, A, 'acoperis'); m.pune(Polygon([(0, 4.6), (3, 6), (3, 6.9), (0, 6.4), (-3, 6.9), (-3, 6)]), 4, 4.3, A, 'acoperis')
    m.p.append((Polygon([(-.14, 4.4), (.14, 4.4), (.14, 6.9), (-.14, 6.9)]), 4, 7.4, R, 'zid')); bila(m, 0, -4.2, 4.4, .75, '#223047', 5)
def p_zoo(m):
    G, F = '#8E99A6', '#7D8894'; p_parc(m); m.p = [x for x in m.p if x[2] < 1.2 or x[0].centroid.y > 1.5]; o = -3.2
    for x, y in ((-1.6, o-1), (-1.6, o+1), (1.7, o-1), (1.7, o+1)): m.pune(cerc(x, y, .75, 14), .8, 3, F, 'coloana')
    n = round(6*m.fin)
    for i in range(n): t = -1+2*(i+.5)/n; m.pune(scale(cerc(.2, o, 1, 28), 3.1*math.sqrt(1-t*t), 2*math.sqrt(1-t*t)), 4.4+1.9*(-1+2*i/n), 4.4+1.9*(-1+2*(i+1)/n), G, 'acoperis')
    bila(m, -3.3, o-.2, 5, 1.55, G, 6)
    for s in (-1, 1): m.p.append((scale(cerc(-2.7, o+s*1.75, 1, 18), 1.15, .22), 4.1, 6.4, F, 'zid'))
    for i in range(5): m.pune(cerc(-4.6-.28*i, o-.2, .5-.05*i, 12), 4.4-.72*(i+1), 4.4-.72*i, G, 'coloana')
OBIECTE = {'avion': (p_avion, 215), 'zoo': (p_zoo, 215), 'c-rest': (c_rest, 200), 'c-mag': (c_mag, 203), 'c-tra': (c_tra, 182), 'c-far': (c_far, 205), 'c-ban': (c_ban, 203), 'c-ben': (c_ben, 205), 'parc': (p_parc, 200), 'parc-lac': (lambda m: p_parc(m, True), 200), 'sat': (p_sat, 203), 'macca': (p_macca, 206), 'bellu': (p_bellu, 205)}
def obiecte():
    o = {}
    for k, (f, az) in OBIECTE.items(): m = Model(); m.fin = 4; f(m); o[k] = (m.p, az)
    return o

def gaseste(cladiri, parti, k):
    """clădirea și părțile ei; `k`: începutul id-ului, mai multe id-uri sau un punct"""
    if isinstance(k, tuple): return dict(xy=k, g=None), []
    b = [x for x in cladiri if x['id'][:8] in k.split()]; ids = {x['id'] for x in b}
    return dict(b[0], g=max((q for x in b for q in polys(x['g'])), key=lambda q: q.area), toate=b), [dict(x, g=q) for x in parti if x['building_id'] in ids and not x['is_underground'] for q in polys(x['g'])]
def etaje(P, k):
    """pe hartă pereții nu au ferestre: la palate, fiecare etaj primește o bandă mai închisă"""
    if k not in PALATE: return P
    o = []; amestec = lambda c: '#'+''.join('%02X' % round(int(c[i:i+2], 16)*.58+int('#5F7182'[i:i+2], 16)*.42) for i in (1, 3, 5))
    for g, z0, z1, c, f in P:
        if f != 'zid' or z1-z0 < 5 or g.area < 60: o.append((g, z0, z1, c, f)); continue
        n = max(1, min(7, round((z1-z0)/4.4))); e = (z1-z0)/n
        for i in range(n):
            a = z0+i*e; o += [(g, a, a+e*.34, c, f), (g, a+e*.34, a+e*.76, amestec(c), 'geam'), (g, a+e*.76, a+e, c, f)]
    return o
def model(r, b, p, fin=1):
    m = Model(); m.fin = fin; r[4](b, p, m); return m.p
def poza(r, b, p):
    """modelul pentru randare: mai multe trepte la cupole, înălțimea și decupajul din POZA"""
    m = model(r, b, p, 7); k, *raza = POZA.get(r[0], (1,)); g = [x[0] for x in m]
    if raza:
        q = max((x for x in p if x['height']), key=lambda x: x['height'])['g'].centroid if r[0] == 'gara' else shapely.union_all(g).centroid; q = drept(q.x, q.y, raza[0]*2, raza[0]*2, axa(b['g'])[4])
        m = [(y, *x[1:]) for x in m for y in polys(x[0].intersection(q)) if y.area > .15]
    return [(a, z0*k, z1*k, c, f) for a, z0, z1, c, f in m]
