import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

/** Emits service-worker.js with every built file precached and a content-derived version. */
function offline() {
  return {
    name: 'aetherfall-offline', apply: 'build',
    closeBundle() {
      const dist = path.resolve('dist'), files = fs.readdirSync(dist, { recursive: true }).map(String).filter((f) => fs.statSync(path.join(dist, f)).isFile() && !/service-worker\.js$|\.map$|\.woff$|_headers$/.test(f)).map((f) => f.split(path.sep).join('/')).sort();
      const hash = createHash('sha256'); const src = fs.readFileSync('src/service-worker.js', 'utf8'); hash.update(src); for (const f of files) hash.update(f).update(fs.readFileSync(path.join(dist, f)));
      const version = hash.digest('hex').slice(0, 12), bytes = files.reduce((n, f) => n + fs.statSync(path.join(dist, f)).size, 0);
      fs.writeFileSync(path.join(dist, 'service-worker.js'), src.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files)));
      console.log(`offline: ${files.length} files, ${(bytes / 1048576).toFixed(2)} MB, version ${version}`);
    },
  };
}

export default defineConfig({
  base: './', plugins: [offline()],
  build: { target: 'es2022', chunkSizeWarningLimit: 900, rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : undefined) } } },
});
