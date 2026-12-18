// The vendored @field-kit/design files are byte-for-byte copies from one field-kit commit. Any edit to a copy, and any
// file in the vendor folder that VENDORED.json doesn't list, fails here; scripts/vendor-design.ts is the way to change them.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'node:test';
import { FILES, PACKAGE, VENDOR_DIR, type Vendored } from '../scripts/vendor-design.ts';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const VENDOR = join(ROOT, VENDOR_DIR);
const record = JSON.parse(readFileSync(join(VENDOR, 'VENDORED.json'), 'utf8')) as Vendored;
const sha256 = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex');

/** Every file under dir, as paths relative to the repository root with forward slashes. */
function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [relative(ROOT, join(dir, e.name)).split(sep).join('/')],
  );
}

describe('vendored @field-kit/design', () => {
  test('names the field-kit commit it was copied from', () => {
    assert.equal(record.source, 'field-kit');
    assert.equal(record.package, '@field-kit/design');
    assert.match(record.commit, /^[0-9a-f]{40}$/);
  });

  test('lists exactly the files the vendoring script copies', () => {
    assert.deepEqual(Object.keys(record.files).sort(), FILES.map((f) => `${PACKAGE}/${f}`).sort());
    for (const [from, { to }] of Object.entries(record.files)) assert.equal(to, `${VENDOR_DIR}/${from.slice(PACKAGE.length + 1)}`);
  });

  for (const [from, spec] of Object.entries(record.files)) {
    test(`${spec.to} is byte for byte the copy of ${from} that VENDORED.json lists`, () => {
      assert.equal(sha256(join(ROOT, spec.to)), spec.sha256);
    });
  }

  test('the vendor folder holds nothing VENDORED.json does not list', () => {
    const listed = new Set([...Object.values(record.files).map((f) => f.to), `${VENDOR_DIR}/VENDORED.json`]);
    assert.deepEqual(walk(VENDOR).filter((f) => !listed.has(f)), []);
  });

  test('every vendored face keeps its SIL Open Font License text beside it', () => {
    const sources = JSON.parse(readFileSync(join(VENDOR, 'fonts/SOURCES.json'), 'utf8')) as {
      fonts: { file: string; license: string; license_file: string; sha256: string }[];
    };
    const faces = FILES.filter((f) => f.endsWith('.woff2'));
    assert.ok(faces.length > 0);
    for (const face of faces) {
      const entry = sources.fonts.find((f) => `fonts/${f.file}` === face);
      assert.ok(entry, `${face} has no entry in SOURCES.json`);
      assert.equal(entry.license, 'OFL-1.1');
      assert.ok((FILES as readonly string[]).includes(`fonts/${entry.license_file}`), `${face}: ${entry.license_file} is not vendored`);
      assert.equal(sha256(join(VENDOR, face)), entry.sha256, `${face} differs from the font SOURCES.json describes`);
    }
  });
});
