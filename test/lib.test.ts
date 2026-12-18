// The checks' shared plumbing: where Chrome is found, and that withSite() closes the server and the browser on every
// path. These tests start no browser: the ones for withSite() hand it a stand-in launcher.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import type { Browser } from 'puppeteer-core';
import { CHROME_CANDIDATES, chromePath, withSite } from '../checks/lib.ts';

const LIB = new URL('../checks/lib.ts', import.meta.url).href;
let dist = '';
before(() => {
  dist = mkdtempSync(join(tmpdir(), 'field-site-lib-'));
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>x</title>\n');
});
after(() => rmSync(dist, { recursive: true, force: true }));

/** Whether anything still answers at base. */
const answers = async (base: string): Promise<boolean> =>
  fetch(`${base}/`).then(
    () => true,
    () => false,
  );


/** A stand-in for puppeteer's Browser: only what withSite() calls. */
function fakeBrowser(close: () => Promise<void>): { browser: Browser; killed: string[] } {
  const killed: string[] = [];
  const browser = {
    close,
    process: () => ({ kill: (signal: string) => killed.push(signal) > 0 }),
  } as unknown as Browser;
  return { browser, killed };
}

describe('chromePath', () => {
  test('uses CHROME_PATH when it is set', () => {
    assert.equal(chromePath({ CHROME_PATH: process.execPath }, []), process.execPath);
  });
  test('refuses a CHROME_PATH that does not exist, naming it, rather than trying the standard installs', () => {
    assert.throws(() => chromePath({ CHROME_PATH: '/nonexistent/chrome' }, [process.execPath]), {
      message: 'CHROME_PATH is /nonexistent/chrome, which does not exist',
    });
  });
  test('takes the first standard install that exists when CHROME_PATH is not set', () => {
    assert.equal(chromePath({}, ['/nonexistent/chrome', process.execPath, '/nonexistent/chromium']), process.execPath);
    assert.equal(chromePath({ CHROME_PATH: '' }, ['/nonexistent/chrome', process.execPath]), process.execPath);
  });
  test('names every path it tried when there is no Chrome', () => {
    assert.throws(() => chromePath({}, ['/nonexistent/a', '/nonexistent/b']), {
      message: 'no Chrome or Chromium at /nonexistent/a, /nonexistent/b; set CHROME_PATH to one',
    });
  });
  test('looks at the standard macOS and Linux installs of Chrome and Chromium', () => {
    for (const p of [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
    ]) {
      assert.ok((CHROME_CANDIDATES as readonly string[]).includes(p), p);
    }
  });
});

describe('withSite', () => {
  test('closes the server when Chrome fails to start, so the process exits on its own', () => {
    // In a child process, because the failure this guards against is a process that never exits.
    const script = [
      `import { withSite } from ${JSON.stringify(LIB)};`,
      'let ran = false;',
      `await withSite(${JSON.stringify(dist)}, async () => { ran = true; }, () => Promise.reject(new Error('Chrome failed to start')))`,
      '  .then(() => process.exit(3), (err) => console.log(`${err.message}; check ran: ${ran}`));',
    ].join('\n');
    // Exiting takes milliseconds; the timeout only turns a regression into a failure instead of a stuck npm test.
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', timeout: 30_000 });
    assert.equal(r.signal, null, 'still running after 30 s: the server was left open');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), 'Chrome failed to start; check ran: false');
  });

  test('closes Chrome and the server when the check throws', async () => {
    let closed = 0;
    const { browser, killed } = fakeBrowser(async () => {
      closed++;
    });
    let base = '';
    await assert.rejects(
      withSite(
        dist,
        async (url) => {
          base = url;
          assert.equal(await answers(url), true);
          throw new Error('page failed to load');
        },
        async () => browser,
      ),
      { message: 'page failed to load' },
    );
    assert.equal(closed, 1);
    assert.deepEqual(killed, []);
    assert.equal(await answers(base), false);
  });

  test("kills Chrome and still closes the server when Chrome won't close", async () => {
    const { browser, killed } = fakeBrowser(() => Promise.reject(new Error('close failed')));
    let base = '';
    const result = await withSite(
      dist,
      async (url) => {
        base = url;
        return 'checked';
      },
      async () => browser,
    );
    assert.equal(result, 'checked');
    assert.deepEqual(killed, ['SIGKILL']);
    assert.equal(await answers(base), false);
  });
});
