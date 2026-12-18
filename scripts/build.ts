// Builds the six static pages into dist/ (or --out <dir>): HTML with the CSS inlined, the two fonts the pages set,
// and the favicon. Node is the build tool only; nothing here runs on the server, and the pages ship no script.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fieldFaviconSVG } from '../src/vendor/field-kit-design/src/index.ts';
import { renderPage } from '../src/layout.ts';
import { pages } from '../src/pages.ts';
import { VENDOR_DIR } from './vendor-design.ts';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
/** Written into every build; the build only replaces a folder that holds it, so --out can't wipe anything else. */
export const MARKER = '.field-site-build';
/** The faces these pages set. The kit's other @font-face rules are left out, so no page names a file it doesn't ship. */
export const FAMILIES = ['Instrument Sans', 'Martian Mono'] as const;
/** Kit stylesheets, in cascade order, then this site's own. */
const KIT_CSS = ['css/tokens.css', 'FONTS', 'css/base.css', 'css/plate.css', 'css/hub-bar.css'] as const;

/** A file of the design package, from the copy vendored into this repository. */
const kitFile = (rel: string): string => join(ROOT, VENDOR_DIR, rel);

/** Comments out, indentation out, blank lines out. Nothing that could change a selector or a value. */
const compact = (css: string): string =>
  css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');

export function pageCSS(): { css: string; fonts: string[] } {
  const faces = [...readFileSync(kitFile('css/fonts.css'), 'utf8').matchAll(/@font-face\s*{[^}]*}/g)].map((m) => m[0]);
  const kept = faces.filter((f) => (FAMILIES as readonly string[]).includes(/font-family:\s*'([^']+)'/.exec(f)?.[1] ?? ''));
  const fonts = kept.map((f) => /url\('\.\.\/fonts\/([^']+)'\)/.exec(f)?.[1] ?? '');
  if (kept.length !== FAMILIES.length || fonts.some((f) => !f)) throw new Error('the kit no longer declares the faces this site sets');
  const parts = KIT_CSS.map((p) =>
    p === 'FONTS' ? kept.map((f) => f.replace(/url\('\.\.\/fonts\//g, "url('/fonts/")).join('\n') : readFileSync(kitFile(p), 'utf8'),
  );
  parts.push(readFileSync(join(ROOT, 'src/styles/site.css'), 'utf8'));
  return { css: compact(parts.join('\n')), fonts };
}

export interface Built {
  file: string;
  bytes: number;
  sha256: string;
}

export function build(outDir: string): Built[] {
  const out = resolve(outDir);
  if (existsSync(out)) {
    const entries = readdirSync(out);
    if (entries.length > 0 && !entries.includes(MARKER)) throw new Error(`${out} holds files this build didn't write; not replacing it`);
    rmSync(out, { recursive: true, force: true });
  }
  mkdirSync(out, { recursive: true });
  const files = new Map<string, string | Buffer>();
  files.set(MARKER, 'field-site build output. npm run build replaces this folder.\n');
  const { css, fonts } = pageCSS();
  const assets = { css, preload: fonts.map((f) => `/fonts/${f}`) };
  for (const page of pages()) files.set(join(page.path.slice(1), 'index.html'), renderPage(page, assets));
  files.set('favicon.svg', `${fieldFaviconSVG()}\n`);
  for (const f of fonts) files.set(join('fonts', f), readFileSync(kitFile(`fonts/${f}`)));
  const built: Built[] = [];
  for (const [file, data] of files) {
    const path = join(out, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
    const bytes = Buffer.byteLength(data);
    if (file !== MARKER) built.push({ file, bytes, sha256: createHash('sha256').update(data).digest('hex') });
  }
  return built.sort((a, b) => a.file.localeCompare(b.file));
}

// Compare real paths: import.meta.url has symlinks resolved, and argv[1] may not.
if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--out');
  const out = i > 0 ? process.argv[i + 1] : join(ROOT, 'dist');
  if (!out) throw new Error('--out needs a folder');
  const built = build(out);
  for (const b of built) console.log(`${b.file.padEnd(34)} ${String(b.bytes).padStart(7)}  ${b.sha256.slice(0, 16)}`);
  console.log(`${built.length} files in ${resolve(out)}`);
}
