// Face pagina de probă (fără GPS): node tools/proba.mjs → proba/
import { execSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync, gunzipSync } from 'node:zlib';
const D = 'proba', all = d => readdirSync(d).flatMap(f => (statSync(join(d, f)).isDirectory() ? all(join(d, f)) : [join(d, f)]));
execSync(`npx vite build --outDir ${D} --emptyOutDir`, { env: { ...process.env, VITE_DEMO: '1' }, stdio: 'inherit' });
// gazda paginii de probă nu servește fișiere binare: le pun în JSON, câte 3 × 3 bucăți de hartă la un loc
const pac = {};
for (const f of all(D)) if (f.endsWith('.gz')) {
  const t = f.match(/harta\/(\d+)\/(\d+)\/(\d+)\.gz$/), k = t ? t.slice(1).join('/') : 'graf', n = t ? `harta/${t[1]}-${Math.floor(t[2] / 3)}-${Math.floor(t[3] / 3)}.json` : 'data/graf.json';
  (pac[n] ??= {})[k] = deflateRawSync(gunzipSync(readFileSync(f)), { level: 9 }).toString('base64');
}
rmSync(join(D, 'harta'), { recursive: true }); rmSync(join(D, 'data/graf.bin.gz')); mkdirSync(join(D, 'harta'));
for (const [n, o] of Object.entries(pac)) writeFileSync(join(D, n), JSON.stringify(o, null, 0).replaceAll('","', '",\n"'));
for (const f of ['manifest.webmanifest']) rmSync(join(D, f), { force: true });
for (const f of all(D)) if (f.endsWith('.mjs')) { // unele gazde nu știu ce e un .mjs
  const v = f.split('/').pop(), n = v.replace('.mjs', '.js'); renameSync(f, f.replace(v, n));
  for (const g of all(join(D, 'assets'))) if (g.endsWith('.js')) { const s = readFileSync(g, 'utf8'); if (s.includes(v)) writeFileSync(g, s.replaceAll(v, n)); }
}
{ const f = join(D, 'data/locuri.json'), d = JSON.parse(readFileSync(f, 'utf8')); d.p = d.p.map(() => ''); writeFileSync(f, JSON.stringify(d)); } // telefoanele nu se folosesc aici
for (const f of ['icon-192.png', 'icon-512.png']) rmSync(join(D, f));
const h = readFileSync(join(D, 'index.html'), 'utf8').replace('<title>Aproape</title>', `<title>Aproape</title>
<meta name="claude:search" content="Aplicație de hartă pentru telefon, în română: o hartă 3D a centrului Bucureștiului, cu restaurante, magazine, stații de transport, farmacii, bănci și benzinării ordonate după minutele de mers. Alegi un loc și vezi traseul pe jos, apoi navigarea simulată, cu distanța care scade. Alte nume: hartă, navigație pietonală, maps.">`).replace(/<link rel="manifest"[^>]*>/, '');
writeFileSync(join(D, 'index.html'), h);
console.log(all(D).length, 'fișiere', (all(D).reduce((s, f) => s + statSync(f).size, 0) / 1e6).toFixed(1), 'MB');
