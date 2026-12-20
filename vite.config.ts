import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
let sha = 'dev';
try { sha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* no git */ }
const BUILD = `${pkg.version} · ${new Date().toISOString().slice(0, 10)} · ${sha}`;

/** Writes dist/sw.js with every built file precached, keyed by a content hash. */
function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'second-ear-sw',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    closeBundle() {
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const f of readdirSync(dir)) {
          const p = join(dir, f);
          if (statSync(p).isDirectory()) walk(p);
          // The staff view's chunk is large and rarely needed: it is cached the first time it is opened (sw runtime cache).
          else if (f !== 'sw.js' && !/vexflow-/.test(f)) files.push(p);
        }
      };
      walk(outDir);
      files.sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(f));
      const list = ['./', ...files.map((f) => './' + relative(outDir, f).split('\\').join('/'))];
      const sw = readFileSync('src/sw-template.js', 'utf8')
        .replace('const VERSION = __VERSION__', 'const VERSION = ' + JSON.stringify(hash.digest('hex').slice(0, 12)))
        .replace('const PRECACHE = __PRECACHE__', 'const PRECACHE = ' + JSON.stringify(list, null, 1));
      writeFileSync(join(outDir, 'sw.js'), sw);
    },
  };
}

export default defineConfig({
  // Relative base: works at https://<user>.github.io/<repo>/ whatever the repo is called.
  base: './',
  define: { __BUILD__: JSON.stringify(BUILD) },
  build: { target: 'es2022', assetsInlineLimit: 0 },
  plugins: [serviceWorker()],
});
