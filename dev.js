// Local development: serves the page and the API, with storage in memory only.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { workspace } from './server/workspace.js';
import { owner } from './server/owner.js';
import { memoryStore } from './server/store.js';

const store = memoryStore(), port = Number(process.env.PORT ?? 8124);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg' };
createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname.startsWith('/api/')) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const request = new Request(url, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined });
    const r = url.pathname === '/api/owner' ? await owner(request, store, process.env.OWNER_KEY ?? 'local-development-key') : await workspace(request, store);
    res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(await r.text());
  }
  const path = normalize(url.pathname).replace(/^[\\/]+/, '') || 'index.html';
  try {
    if (path.includes('..')) throw 0;
    const file = await readFile(join(import.meta.dirname, extname(path) ? path : `${path}.html`));
    res.writeHead(200, { 'Content-Type': types[extname(path) || '.html'] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(file);
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
