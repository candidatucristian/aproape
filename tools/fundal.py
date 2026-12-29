# Fundalurile hărților „Satelit” și „Geografie”: python tools/fundal.py
#   satelit.webp  Sentinel-2 L2A, 28 iunie 2026, 10 m pe pixel (Copernicus, date deschise)
#   relief.webp   altitudinea solului din Copernicus DEM GLO-30, colorată ca într-un atlas
#   curbe.json    curbe de nivel din 5 în 5 metri
import json, math, os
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
rgb = np.stack([citeste(SC + f'B0{b}.tif', 10)[0] for b in (4, 3, 2)], -1)
lo = np.percentile(rgb.reshape(-1, 3), .5, axis=0); hi = np.percentile(rgb.reshape(-1, 3), 99.3, axis=0).mean(); print('satelit', rgb.shape, lo, hi)
x = np.clip((rgb - lo * .85) / (hi - lo.mean() * .85), 0, None); x = np.clip(1 - np.exp(-1.9 * x), 0, 1) ** .82; g = x.mean(-1, keepdims=True); x = np.clip(g + (x - g) * 1.12, 0, 1)
im = Image.fromarray((x * 255).astype('u1')); im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2.4, 90, 2)); im.save(f'{OUT}/fundal/satelit.webp', quality=72, method=6)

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
        if len(l) < 24: continue
        l = l[::3] if len(l) > 40 else l
        f.append(dict(type='Feature', properties=dict(m=m), geometry=dict(type='LineString', coordinates=[[round(math.degrees(p[0] / 6378137), 5), round(math.degrees(2 * math.atan(math.exp(p[1] / 6378137)) - math.pi / 2), 5)] for p in l])))
json.dump(dict(type='FeatureCollection', features=f), open(f'{OUT}/fundal/curbe.json', 'w'), separators=(',', ':'))
for n in ('satelit.webp', 'relief.webp', 'curbe.json'): print(n, os.path.getsize(f'{OUT}/fundal/{n}') // 1024, 'KB')
