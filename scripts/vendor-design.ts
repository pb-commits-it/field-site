// Copies the @field-kit/design files this site uses from a field-kit commit into src/vendor/field-kit-design/, byte
// for byte, and lists the commit and each file's SHA-256 in VENDORED.json there. test/vendored.test.ts fails if a copy
// changes or a file appears that the list doesn't name, so the vendored package only changes by running this again.
// Usage: node scripts/vendor-design.ts <field-kit git repository> <commit>
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
/** Where the package sits in field-kit. */
export const PACKAGE = 'packages/design';
/** Where its copies sit in this repository. */
export const VENDOR_DIR = 'src/vendor/field-kit-design';

/**
 * What the site uses: the stylesheets the build inlines, the two faces the pages set with their licence texts and the
 * kit's record of where every face comes from, and the TypeScript sources behind the package's index.
 */
export const FILES = [
  'css/tokens.css',
  'css/fonts.css',
  'css/base.css',
  'css/plate.css',
  'css/hub-bar.css',
  'fonts/SOURCES.json',
  'fonts/instrument-sans-var.woff2',
  'fonts/martian-mono-var.woff2',
  'fonts/licenses/instrument-sans-OFL.txt',
  'fonts/licenses/martian-mono-OFL.txt',
  'src/index.ts',
  'src/clients.ts',
  'src/contrast.ts',
  'src/html.ts',
  'src/hub-bar.ts',
  'src/marks.ts',
  'src/plate.ts',
  'src/tokens.ts',
  'src/wordmarks.ts',
] as const;

export interface Vendored {
  source: 'field-kit';
  package: '@field-kit/design';
  commit: string;
  /** Keyed by the file's path in field-kit. */
  files: Record<string, { to: string; sha256: string }>;
}

export function vendor(kit: string, commit: string): Vendored {
  const git = (...args: string[]): Buffer => execFileSync('git', ['-C', kit, ...args], { maxBuffer: 64 * 1024 * 1024 });
  const full = git('rev-parse', '--verify', `${commit}^{commit}`).toString().trim();
  const record: Vendored = { source: 'field-kit', package: '@field-kit/design', commit: full, files: {} };
  const dir = join(ROOT, VENDOR_DIR);
  rmSync(dir, { recursive: true, force: true });
  for (const file of FILES) {
    const body = git('show', `${full}:${PACKAGE}/${file}`);
    const dest = join(dir, file);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, body);
    record.files[`${PACKAGE}/${file}`] = { to: `${VENDOR_DIR}/${file}`, sha256: createHash('sha256').update(body).digest('hex') };
  }
  writeFileSync(join(dir, 'VENDORED.json'), `${JSON.stringify(record, null, 2)}\n`);
  return record;
}

// Compare real paths: import.meta.url has symlinks resolved, and argv[1] may not.
if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [kit, commit] = process.argv.slice(2);
  if (!kit || !commit) {
    console.error('usage: node scripts/vendor-design.ts <field-kit git repository> <commit>');
    process.exitCode = 2;
  } else {
    const record = vendor(kit, commit);
    console.log(`vendored ${Object.keys(record.files).length} files of @field-kit/design from field-kit ${record.commit}`);
  }
}
