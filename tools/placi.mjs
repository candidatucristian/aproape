// Face plăcile vectoriale (public/harta/z/x/y.gz) din straturile scrise de tools/date.py
//   node tools/placi.mjs <folder de lucru>
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path';
import * as gvt from '@maplibre/geojson-vt'; import * as vp from '@maplibre/vt-pbf';
const make = gvt.default ?? gvt.geojsonvt ?? gvt.GeoJSONVT, src = process.argv[2], out = 'public/harta';
const read = n => fs.readFileSync(`${src}/${n}.ndjson`, 'utf8').trim().split('\n').map(l => JSON.parse(l));
const EXT = 8192;
// strat: [fișier, zoom minim, filtru pe zoom]
const L = [
  ['verde', 11], ['apa', 11], ['piete', 13],
  ['strazi', 11, (p, z) => p.k <= (z < 12 ? 2 : z < 13 ? 3 : z < 14 ? 4 : 6)],
  ['sine', 12], ['umbre', 13], ['copaci', 14], ['cladiri', 13, (p, z) => z > 13 || p.a], ['repere', 14],
];
fs.rmSync(out, { recursive: true, force: true });
const [W, S, E, N] = JSON.parse(fs.readFileSync('public/data/meta.json')).zona;
const tx = (l, z) => Math.floor((l + 180) / 360 * 2 ** z), ty = (l, z) => { const s = Math.sin(l * Math.PI / 180); return Math.floor((.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z); };
const tiles = new Map();
for (const [n, zmin, f] of L) {
  const feats = read(n);
  for (let z = zmin; z <= 14; z++) {
    const fs_ = f ? feats.filter(x => f(x.properties, z)) : feats; if (!fs_.length) continue;
    const opt = { maxZoom: z, indexMaxZoom: z, indexMaxPoints: 0, extent: EXT, buffer: n === 'cladiri' || n === 'copaci' || n === 'repere' ? 64 : 160, tolerance: z === 14 ? .6 : 3 };
    const ix = typeof make === 'function' && !/^class/.test(make.toString()) ? make({ type: 'FeatureCollection', features: fs_ }, opt) : new make({ type: 'FeatureCollection', features: fs_ }, opt);
    for (let x = tx(W, z); x <= tx(E, z); x++) for (let y = ty(N, z); y <= ty(S, z); y++) {
      const t = ix.getTile(z, x, y); if (!t || !t.features.length) continue;
      const k = `${z}/${x}/${y}`; if (!tiles.has(k)) tiles.set(k, {}); tiles.get(k)[n] = t;
    }
  }
}
let tot = 0, max = 0; const st = {};
for (const [k, l] of tiles) {
  const b = zlib.gzipSync(vp.fromGeojsonVt(l, { version: 2, extent: EXT }), { level: 9 }), f = `${out}/${k}.gz`;
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); tot += b.length; max = Math.max(max, b.length);
  const z = k.split('/')[0]; st[z] = (st[z] || 0) + b.length;
}
fs.writeFileSync('public/data/placi.json', JSON.stringify([...tiles.keys()]));
console.log(tiles.size, 'plăci', (tot / 1e6).toFixed(1), 'MB, cea mai mare', (max / 1e3).toFixed(0), 'KB', st);
