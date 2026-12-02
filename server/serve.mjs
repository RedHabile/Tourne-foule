import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createLeaderboard } from './leaderboard.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const { values } = parseArgs({
  strict: false,
  allowPositionals: true,
  options: { dev: { type: 'boolean' }, preview: { type: 'boolean' }, port: { type: 'string' }, host: { type: 'string' } },
});
const port = Number(values.port ?? process.env.PORT ?? (values.dev ? 5173 : values.preview ? 4173 : 3000));
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid HTTP port.');
const host = typeof values.host === 'string' ? values.host : process.env.HOST ?? '0.0.0.0';
const storage = resolve(process.env.LEADERBOARD_FILE ?? resolve(root, '.data/leaderboard.json'));
const leaderboard = await createLeaderboard(storage);
const document = values.dev ? null : await readFile(resolve(root, 'dist/index.html')).catch((error) => {
  if (error.code === 'ENOENT') throw new Error('Run npm run build before starting the production server.');
  throw error;
});

let vite;
const http = createServer((req, res) => {
  let path;
  try {
    path = new URL(req.url ?? '/', 'http://localhost').pathname;
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (path === '/api' || path.startsWith('/api/')) {
    void leaderboard(req, res, path);
  } else if (vite) {
    vite.middlewares(req, res, () => res.writeHead(404).end());
  } else if ((req.method === 'GET' || req.method === 'HEAD') && (path === '/' || path === '/index.html')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(req.method === 'GET' ? document : undefined);
  } else {
    res.writeHead(404).end();
  }
});

if (values.dev) {
  const { createServer: createViteServer } = await import('vite');
  vite = await createViteServer({
    root,
    appType: 'spa',
    server: {
      middlewareMode: true,
      hmr: { server: http },
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.data/**', '**/server/**', storage, `${storage}.tmp`] },
    },
  });
}

http.listen(port, host, () => console.log(`TourniFoule: http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`));