import { readdirSync, statSync, writeFileSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';

/** Scrie sw.js: după prima deschidere, aplicația merge și fără internet. */
const offline = (): Plugin => ({
  name: 'offline', apply: () => process.env.VITE_DEMO !== '1',
  closeBundle() {
    if (this.meta.watchMode) return;
    const all = (d: string): string[] => readdirSync(d).flatMap(f => (statSync(join(d, f)).isDirectory() ? all(join(d, f)) : [join(d, f)]));
    // fișierele ascunse nu ajung pe GitHub Pages; unul singur lipsă ar anula toată salvarea
    const files = all('dist').map(f => relative('dist', f).replaceAll('\\', '/')).filter(f => f !== 'sw.js' && !f.endsWith('.map') && !/(^|\/)\./.test(f));
    const h = createHash('sha1'); for (const f of files) h.update(f).update(readFileSync(join('dist', f)));
    writeFileSync('dist/sw.js', readFileSync('src/sw.js', 'utf8').replace('__VERSIUNE__', h.digest('hex').slice(0, 10)).replace('__FISIERE__', JSON.stringify(files)));
  },
});
export default defineConfig({ base: './', oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } }, plugins: [offline()], build: { target: 'es2022', chunkSizeWarningLimit: 1600, rollupOptions: { output: { assetFileNames: a => (a.names?.[0]?.endsWith('.mjs') ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]') } } }, server: { host: true }, test: { include: ['tests/*.test.ts'] } } as any);
