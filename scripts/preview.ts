// Serves dist/ at http://127.0.0.1:4173 for a look in a browser. Loopback only; stop it with Ctrl-C.
// /support/durable-approval-gate/ belongs to the durable-approval-gate repo (ADR 006), so here it answers 404.
import { fileURLToPath } from 'node:url';
import { serve } from './serve.ts';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const { url } = await serve(dist, Number(process.env['PORT'] ?? 4173));
console.log(`serving ${dist} at ${url}/`);
