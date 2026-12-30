import { existsSync, readdirSync, renameSync, statSync, writeFileSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';

const all = (d: string): string[] => readdirSync(d).sort().flatMap(f => (statSync(join(d, f)).isDirectory() ? all(join(d, f)) : [join(d, f)]));
const proba = process.env.VITE_DEMO === '1';
/** Folderele cu date primesc în nume amprenta conținutului: `harta` → `harta-1a2b3c4d`. */
const dosare = () => Object.fromEntries(['data', 'harta', 'fundal', 'sprite', 'stiluri'].filter(d => existsSync(join('public', d))).map(d => {
  const h = createHash('sha1'); for (const f of all(join('public', d))) h.update(relative('public', f)).update(readFileSync(f)); return [d, `${d}-${h.digest('hex').slice(0, 8)}`];
}));

/** Redenumește folderele și scrie sw.js: după prima deschidere, aplicația merge și fără internet. */
const offline = (D: Record<string, string>): Plugin => ({
  name: 'offline', apply: () => !proba,
  closeBundle() {
    if (this.meta.watchMode) return;
    for (const [a, b] of Object.entries(D)) if (existsSync(join('dist', a))) renameSync(join('dist', a), join('dist', b));
    // fișierele ascunse nu ajung pe GitHub Pages; unul singur lipsă ar anula toată salvarea
    const files = all('dist').map(f => relative('dist', f).replaceAll('\\', '/')).filter(f => f !== 'sw.js' && !f.endsWith('.map') && !/(^|\/)\./.test(f));
    const h = createHash('sha1'); for (const f of files) h.update(f).update(readFileSync(join('dist', f)));
    writeFileSync('dist/sw.js', readFileSync('src/sw.js', 'utf8').replace('__VERSIUNE__', h.digest('hex').slice(0, 10)).replace('__FISIERE__', JSON.stringify(files)));
  },
});
/** Datele hărții încep să se descarce odată cu pagina, nu abia după ce pornește programul. */
const dinainte = (D: Record<string, string>): Plugin => ({
  name: 'dinainte', apply: 'build',
  transformIndexHtml: () => (D.data ? ['graf.bin.gz', 'strazi.json', 'meta.json', 'locuri.json', 'statii.json', 'repere.json', 'numere.json', 'placi.json'].map(f => ({ tag: 'link', attrs: { rel: 'preload', as: 'fetch', crossorigin: 'anonymous', href: `./${D.data}/${f}` }, injectTo: 'head' as const })) : []),
});
export default defineConfig(({ command }) => {
  const D = command === 'build' && !proba ? dosare() : {};
  return { base: './', define: { __DOSARE__: JSON.stringify(D) }, oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } }, plugins: [offline(D), dinainte(D)], build: { target: 'es2022', chunkSizeWarningLimit: 1600, rollupOptions: { output: { assetFileNames: (a: any) => (a.names?.[0]?.endsWith('.mjs') ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]') } } }, server: { host: true }, test: { include: ['tests/*.test.ts'] } } as any;
});
