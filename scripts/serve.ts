// A static file server for previews and checks, bound to 127.0.0.1 only. It serves a build folder the way the
// production host will: /path/ answers with /path/index.html, unknown paths answer 404, and nothing is compressed.
import { createServer, type Server } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import type { AddressInfo } from 'node:net';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

export interface Served {
  url: string;
  close: () => Promise<void>;
}

export function serve(dir: string, port = 0): Promise<Served> {
  const root = resolve(dir);
  const server: Server = createServer((req, res) => {
    const send = (status: number, body: string | Buffer, type = 'text/plain; charset=utf-8', extra: Record<string, string> = {}): void => {
      res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'method not allowed\n', undefined, { allow: 'GET, HEAD' });
    let path: string;
    try {
      path = decodeURIComponent(new URL(req.url ?? '/', 'http://127.0.0.1').pathname);
    } catch {
      return send(400, 'bad request\n');
    }
    if (path.includes('\0') || path.split('/').includes('..')) return send(400, 'bad request\n');
    let file = resolve(join(root, path));
    if (file !== root && !file.startsWith(root + sep)) return send(400, 'bad request\n');
    try {
      const st = statSync(file);
      if (st.isDirectory()) {
        if (!path.endsWith('/')) return send(301, '', undefined, { location: `${path}/` });
        file = join(file, 'index.html');
      }
      const body = readFileSync(file);
      return send(200, body, TYPES[extname(file)] ?? 'application/octet-stream');
    } catch {
      return send(404, 'not found\n');
    }
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => {
      const { port: p } = server.address() as AddressInfo;
      ok({ url: `http://127.0.0.1:${p}`, close: () => new Promise<void>((done) => server.close(() => done())) });
    });
  });
}
