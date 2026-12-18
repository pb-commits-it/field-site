// The honesty rule's four claim words appear only where a visitor can check the evidence. This hub has no such
// evidence (no project is deployed, nothing has run in public), so the check allows none of them: not in any page's
// text or attributes, the README, docs/, or test names. "to be measured" is the agreed wording for a value that
// doesn't exist yet and is allowed. Exit 1 on any hit.
// Usage: node checks/claims.ts [--dist dir] [--root dir] [--json out.json]
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, pagePaths, parseArgs, run, writeJSON } from './lib.ts';

export const CLAIM_WORDS = ['recorded', 'verified', 'live', 'measured'] as const;
const PATTERN = new RegExp(`\\b(${CLAIM_WORDS.join('|')})\\b`, 'gi');
const ALLOWED = /\bto be measured\b/gi;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
const decode = (s: string): string => s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e: string) => ENTITIES[e.toLowerCase()] ?? (e.startsWith('#x') ? String.fromCodePoint(parseInt(e.slice(2), 16)) : e.startsWith('#') ? String.fromCodePoint(Number(e.slice(1))) : m));

/** What a visitor or a screen reader can meet in a page: text, and the attributes that are read out or shown. */
export function pageText(html: string): string {
  const body = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  // HTML allows a value in double quotes, in single quotes or, without spaces or quotes, bare.
  const attrs = [
    ...body.matchAll(/\s(?:alt|title|aria-label|aria-description|placeholder|content|value)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi),
  ].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
  const text = body.replace(/<[^>]+>/g, ' '); // the title's text included
  return decode([text, ...attrs].join('\n'));
}

/** Names given to test() and describe() in a test file. */
export function testNames(source: string): string[] {
  return [...source.matchAll(/\b(?:test|it|describe|suite)\s*\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2] ?? '');
}

export function hits(text: string): string[] {
  const out: string[] = [];
  const cleared = text.replace(ALLOWED, '');
  for (const m of cleared.matchAll(PATTERN)) {
    const at = m.index ?? 0;
    out.push(`"${cleared.slice(Math.max(0, at - 30), at + 30).replace(/\s+/g, ' ').trim()}"`);
  }
  return out;
}

const files = (dir: string, ext: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir).flatMap((n) => {
        const p = join(dir, n);
        return statSync(p).isDirectory() ? (n === 'fixtures' ? [] : files(p, ext)) : n.endsWith(ext) ? [p] : [];
      })
    : [];

// Run as `node checks/claims.ts`, not when the tests import the helpers above.
// Compare real paths: import.meta.url has symlinks resolved, and argv[1] may not.
if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run(async () => {
    const { dist, json, rest } = parseArgs();
    const r = rest.indexOf('--root');
    const root = r >= 0 ? (rest[r + 1] ?? ROOT) : ROOT;
    const found: { where: string; hits: string[] }[] = [];
    const scan = (where: string, text: string): void => {
      const h = hits(text);
      if (h.length) found.push({ where, hits: h });
    };
    const pages = pagePaths(dist);
    for (const path of pages) scan(`page ${path}`, pageText(readFileSync(join(dist, path, 'index.html'), 'utf8')));
    const docs = [join(root, 'README.md'), ...files(join(root, 'docs'), '.md')].filter(existsSync);
    for (const f of docs) scan(relative(root, f), readFileSync(f, 'utf8'));
    const tests = files(join(root, 'test'), '.ts');
    for (const f of tests) for (const name of testNames(readFileSync(f, 'utf8'))) scan(`test name in ${relative(root, f)}`, name);
    for (const f of found) console.log(`FAIL ${f.where}: ${f.hits.join(', ')}`);
    console.log(`${pages.length} pages, ${docs.length} docs, test names in ${tests.length} files: ${found.length === 0 ? 'no claim words' : `${found.length} with claim words`}`);
    writeJSON(json, { words: CLAIM_WORDS, allowed: 'to be measured', found });
    return found.length === 0;
  });
}
