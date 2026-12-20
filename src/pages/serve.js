/**
 * Zero-dependency static server for UI prototype pages.
 *
 * Serves the repository root so ES modules under `src/` can load in the
 * browser. Defaults to port 5173 to match the mock API CORS origin.
 *
 * @module src/pages/serve
 */

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const HOST = process.env.HOST ?? '127.0.0.1';
const PORT = Number.parseInt(process.env.PORT ?? '5173', 10);

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') {
    pathname = '/src/pages/widgets.html';
  }

  const filePath = safePath(pathname);
  if (!filePath || !existsSync(filePath) || !statSync(filePath).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  const type = MIME_TYPES[extname(filePath)] ?? 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type });
  createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`UI prototype server listening on http://localhost:${PORT}/src/pages/widgets.html`);
});

/**
 * Resolve a URL path inside the repository root.
 *
 * @param {string} pathname
 * @returns {string|null}
 */
function safePath(pathname) {
  const relative = normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '');
  const resolved = resolve(join(ROOT, relative));
  if (resolved !== ROOT && !resolved.startsWith(ROOT + sep)) {
    return null;
  }
  return resolved;
}
