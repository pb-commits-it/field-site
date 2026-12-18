// npm run lint is what CI's lint job runs after npm ci --ignore-scripts: ESLint at exact versions over the whole tree,
// the vendored design files left to their own SHA-256 test.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'node:test';
import { ESLint } from 'eslint';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string>; devDependencies: Record<string, string> };
const LINT_PACKAGES = ['eslint', '@eslint/js', 'typescript-eslint'];

describe('lint', () => {
  test('npm run lint runs ESLint, pinned to exact versions', () => {
    assert.equal(pkg.scripts['lint'], 'eslint .');
    for (const name of LINT_PACKAGES) {
      const pin = pkg.devDependencies[name];
      assert.match(pin ?? '', /^\d+\.\d+\.\d+$/, `${name} is not pinned exactly: ${pin}`);
      const installed = (JSON.parse(readFileSync(require.resolve(`${name}/package.json`), 'utf8')) as { version: string }).version;
      assert.equal(installed, pin, `${name} installed at ${installed}, pinned at ${pin}`);
    }
  });

  test('passes the tree and leaves out the build, the dependencies and the vendored design files', async () => {
    const eslint = new ESLint({ cwd: ROOT });
    const results = await eslint.lintFiles(['.']);
    const problems = results.flatMap((r) => r.messages.map((m) => `${r.filePath}:${m.line} ${m.ruleId ?? ''} ${m.message}`));
    assert.deepEqual(problems, []);
    assert.ok(results.some((r) => r.filePath === join(ROOT, 'checks/lib.ts')));
    for (const ignored of ['dist/index.html', 'node_modules/eslint/package.json', 'src/vendor/field-kit-design/src/index.ts']) {
      assert.equal(await eslint.isPathIgnored(join(ROOT, ignored)), true, ignored);
    }
  });

  test('fails a TypeScript file with an unused import', async () => {
    const eslint = new ESLint({ cwd: ROOT });
    const [r] = await eslint.lintText("import { readFileSync } from 'node:fs';\nexport const x = 1;\n", { filePath: join(ROOT, 'checks/example.ts') });
    assert.ok(r);
    assert.deepEqual(r.messages.map((m) => m.ruleId), ['@typescript-eslint/no-unused-vars']);
  });
});
