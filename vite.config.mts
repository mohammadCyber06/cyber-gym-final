import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/** Writes dist/sw.js with the exact list of built static files and a content-derived version. */
function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'cyber-gym-sw',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    closeBundle() {
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const path = join(dir, name);
          if (statSync(path).isDirectory()) walk(path);
          else if (name !== 'sw.js') files.push('/' + relative(outDir, path).replaceAll('\\', '/'));
        }
      };
      walk(outDir);
      files.sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(join(outDir, f)));
      const template = readFileSync('scripts/sw-template.js', 'utf8');
      hash.update(template);
      // the host redirects /index.html to /, and a redirected response cannot answer a navigation
      const shell = files.map((f) => (f === '/index.html' ? '/' : f));
      this.fs.writeFile(
        join(outDir, 'sw.js'),
        template
          .replace('__VERSION__', hash.digest('hex').slice(0, 12))
          .replace('__SHELL__', JSON.stringify(shell)),
      );
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  for (const key of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']) {
    if (!env[key]) throw new Error(`Missing ${key}. Copy .env.example to .env.local and fill it in.`);
  }
  return {
    plugins: [react(), tailwindcss(), serviceWorker()],
    server: { port: 5173 },
    build: { sourcemap: false },
  };
});
