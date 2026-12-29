# Fundalurile hărților „Satelit” și „Geografie”: python tools/fundal.py
#   sat/z/x/y.webp  Sentinel-2 L2A, 28 iunie 2026, 10 m pe pixel (Copernicus, date deschise)
#   relief.webp   altitudinea solului din Copernicus DEM GLO-30, colorată ca într-un atlas
#   curbe.json    curbe de nivel din 5 în 5 metri
import json, math, os, shutil
import numpy as np, rasterio, contourpy
from PIL import Image, ImageFilter
from rasterio.crs import CRS
from rasterio.enums import Resampling
from rasterio.transform import from_bounds
from rasterio.vrt import WarpedVRT
from scipy import ndimage as nd

OUT = os.path.join(os.path.dirname(__file__), '../public'); M = CRS.from_epsg(3857)
os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR'); os.environ.setdefault('CURL_CA_BUNDLE', os.environ.get('SSL_CERT_FILE', '/etc/ssl/certs/ca-certificates.crt'))
W, S, E, N = json.load(open(f'{OUT}/data/meta.json'))['zona']; W -= .032; S -= .032; E += .032; N += .032
mx = lambda lo: math.radians(lo) * 6378137; my = lambda la: math.log(math.tan(math.pi / 4 + math.radians(la) / 2)) * 6378137
K = math.cos(math.radians((S + N) / 2)); B = (mx(W), my(S), mx(E), my(N))
def citeste(u, m, b=1):
    w, h = round((B[2] - B[0]) * K / m), round((B[3] - B[1]) * K / m)
    with rasterio.open(u) as s, WarpedVRT(s, crs=M, transform=from_bounds(*B, w, h), width=w, height=h, resampling=Resampling.cubic) as v: return v.read(b).astype('f4'), s.nodata

# ------------------------------------------------------------ satelit
SC = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/35/T/MK/2026/6/S2C_35TMK_20260628_0_L2A/'
# plăci de 512 px: nivelul 13 (6,8 m pe pixel, puțin mai fin decât imaginea) și, micșorate, 12, 11 și 10
Z = 13; L = 2 * math.pi * 6378137 / 2 ** Z; o = math.pi * 6378137; T0, T1, U0, U1 = int((B[0] + o) // L), int((B[2] + o) // L), int((o - B[3]) // L), int((o - B[1]) // L)
T0, U0 = T0 // 8 * 8, U0 // 8 * 8; T1, U1 = T1 // 8 * 8 + 7, U1 // 8 * 8 + 7; BB = (T0 * L - o, o - (U1 + 1) * L, (T1 + 1) * L - o, o - U0 * L); w, h = (T1 - T0 + 1) * 512, (U1 - U0 + 1) * 512
def banda(b):
    with rasterio.open(SC + f'B0{b}.tif') as s, WarpedVRT(s, crs=M, transform=from_bounds(*BB, w, h), width=w, height=h, resampling=Resampling.cubic) as v: return v.read(1).astype('f4')
rgb = np.stack([banda(b) for b in (4, 3, 2)], -1)
px = L / 512; nou = rgb[int((BB[3] - B[3]) / px):int((BB[3] - B[1]) / px):2, int((B[0] - BB[0]) / px):int((B[2] - BB[0]) / px):2].reshape(-1, 3)   # culorile se potrivesc după zona noastră
lo = np.percentile(nou, .5, axis=0); hi = np.percentile(nou, 99.3, axis=0).mean(); print('satelit', rgb.shape, lo, hi)
x = np.clip((rgb - lo * .85) / (hi - lo.mean() * .85), 0, None); x = np.clip(1 - np.exp(-1.9 * x), 0, 1) ** .82; g = x.mean(-1, keepdims=True); x = np.clip(g + (x - g) * 1.12, 0, 1)
im = Image.fromarray((x * 255).astype('u1')); im = im.filter(ImageFilter.UnsharpMask(2, 90, 2)); n = tot = 0
shutil.rmtree(f'{OUT}/fundal/sat', ignore_errors=True)
for z in (13, 12, 11, 10):
    k = 2 ** (13 - z); q = im if k == 1 else im.resize((im.width // k, im.height // k), Image.LANCZOS)
    for i in range(q.width // 512):
        for j in range(q.height // 512):
            x, y = T0 // k + i, U0 // k + j; l = 2 * math.pi * 6378137 / 2 ** z; b = (x * l - o, o - (y + 1) * l, (x + 1) * l - o, o - y * l)
            if b[2] <= B[0] or b[0] >= B[2] or b[3] <= B[1] or b[1] >= B[3]: continue
            f = f'{OUT}/fundal/sat/{z}/{x}/{y}.webp'; os.makedirs(os.path.dirname(f), exist_ok=True); q.crop((i * 512, j * 512, i * 512 + 512, j * 512 + 512)).save(f, quality=70, method=6); n += 1; tot += os.path.getsize(f)
print('plăci satelit', n, tot // 1024, 'KB')

# ------------------------------------------------------------ relief
d = None
for t in ('E025', 'E026'):
    a, nod = citeste(f'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N44_00_{t}_00_DEM/Copernicus_DSM_COG_10_N44_00_{t}_00_DEM.tif', 15); d = a if d is None else np.where(d > 1, d, a)
print('altitudine brută', d.shape, d.min(), d.max())
# modelul include clădirile: iau partea de jos din fiecare vecinătate, apoi netezesc
sol = nd.gaussian_filter(nd.percentile_filter(d, 12, size=21), 9); print('sol', np.percentile(sol, [0, 5, 50, 95, 100]).round(1))
TR = [(55, '#8DBE8B'), (62, '#A9CC92'), (68, '#C6D99E'), (74, '#E2E3AC'), (80, '#EFDDA3'), (86, '#E8C98A'), (92, '#DDB177'), (100, '#CF9A66')]
rg = np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] for _, c in TR], 'f4'); al = [a for a, _ in TR]
c = np.stack([np.interp(sol, al, rg[:, i]) for i in range(3)], -1)
gy, gx = np.gradient(sol, 15); z = 14; n = 1 / np.sqrt((gx * z) ** 2 + (gy * z) ** 2 + 1); um = np.clip((-gx * z * -.5 + gy * z * -.5 * -1 + .707) * n / .707, .55, 1.3)
c = np.clip(c * (.42 + .58 * um[..., None]), 0, 255); Image.fromarray(c.astype('u1')).save(f'{OUT}/fundal/relief.webp', quality=86, method=6)
h, w = sol.shape; f = []
xs = B[0] + (np.arange(w) + .5) / w * (B[2] - B[0]); ys = B[3] - (np.arange(h) + .5) / h * (B[3] - B[1]); cg = contourpy.contour_generator(xs, ys, sol)
for m in range(45, 120, 5):
    for l in cg.lines(m):
        if len(l) < 30: continue
        l = l[::4] if len(l) > 40 else l
        f.append(dict(type='Feature', properties=dict(m=m), geometry=dict(type='LineString', coordinates=[[round(math.degrees(p[0] / 6378137), 5), round(math.degrees(2 * math.atan(math.exp(p[1] / 6378137)) - math.pi / 2), 5)] for p in l])))
json.dump(dict(type='FeatureCollection', features=f), open(f'{OUT}/fundal/curbe.json', 'w'), separators=(',', ':'))
for n in ('relief.webp', 'curbe.json'): print(n, os.path.getsize(f'{OUT}/fundal/{n}') // 1024, 'KB')
