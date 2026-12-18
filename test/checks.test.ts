// Each check passes on the real build and exits 1 on a copy of it with one defect added. The browser checks run one
// at a time (npm test passes --test-concurrency=1, and every spawn below waits for the last to finish).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, test } from 'node:test';
import { build } from '../scripts/build.ts';
import { hits, pageText, testNames } from '../checks/claims.ts';
import { median, readRun, summarise, type Report } from '../checks/lhsummary.ts';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const PLATE = '<p class="fk-plate" role="note">Demo · fictional client</p>';
let work = '';
let good = '';

before(() => {
  work = mkdtempSync(join(tmpdir(), 'field-site-checks-'));
  good = join(work, 'good');
  build(good);
});
after(() => rmSync(work, { recursive: true, force: true }));

/** A copy of the build holding only the hub, with one change made to its HTML. */
function variant(name: string, change: (html: string) => string): string {
  const dir = join(work, name);
  mkdirSync(dir, { recursive: true });
  cpSync(join(good, 'index.html'), join(dir, 'index.html'));
  cpSync(join(good, 'fonts'), join(dir, 'fonts'), { recursive: true });
  cpSync(join(good, 'favicon.svg'), join(dir, 'favicon.svg'));
  const before = readFileSync(join(dir, 'index.html'), 'utf8');
  const after = change(before);
  assert.notEqual(after, before, `${name}: the change didn't apply`);
  writeFileSync(join(dir, 'index.html'), after);
  return dir;
}
const intoMain = (snippet: string) => (html: string) => html.replace('<main id="main">', `<main id="main">${snippet}`);

function check(script: string, ...args: string[]): { status: number | null; out: string } {
  const r = spawnSync(process.execPath, [join('checks', `${script}.ts`), ...args], { cwd: ROOT, encoding: 'utf8', timeout: 300_000 });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

describe('browser checks when Chrome cannot start', () => {
  // Each must report that it couldn't run and exit 2 at once, not wait on its open server. Exiting takes well under a
  // second; the 30 s timeout only turns a regression into a failure instead of a stuck npm test.
  for (const script of ['axe', 'overflow', 'plate']) {
    test(`${script} exits 2 and says why`, () => {
      const r = spawnSync(process.execPath, [join('checks', `${script}.ts`), '--dist', good], {
        cwd: ROOT,
        encoding: 'utf8',
        env: { ...process.env, CHROME_PATH: '/nonexistent' },
        timeout: 30_000,
      });
      assert.equal(r.signal, null, `${script} was still running after 30 s`);
      assert.equal(r.status, 2, `${r.stdout}${r.stderr}`);
      assert.match(r.stderr, /could not run: .*\/nonexistent/);
    });
  }
  test('lighthouse exits 2 and says why', () => {
    const r = spawnSync(process.execPath, [join('checks', 'lighthouse.ts'), '--dist', good, '--runs', '1', '--out', join(work, 'lighthouse')], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { ...process.env, CHROME_PATH: '/nonexistent' },
      timeout: 30_000,
    });
    assert.equal(r.signal, null, 'lighthouse was still running after 30 s');
    assert.equal(r.status, 2, `${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /could not run: .*\/nonexistent/);
  });
});

describe('claims check as a module', () => {
  test('importing it runs no scan: only `node checks/claims.ts` does', () => {
    const url = new URL('../checks/claims.ts', import.meta.url).href;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(url)});`], {
      cwd: work,
      encoding: 'utf8',
      timeout: 30_000,
    });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    assert.equal(`${r.stdout}${r.stderr}`, '');
  });
});

describe('axe check', () => {
  test('passes the real build: no violations on any page at either size', () => {
    const r = check('axe', '--dist', good);
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /0 violations across 12 page states/);
  });
  test('fails an image with no text alternative', () => {
    const r = check('axe', '--dist', variant('axe-alt', intoMain('<img src="/favicon.svg" width="16" height="16">')));
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /violation image-alt/);
  });
  test('fails text below 4.5:1 on a flat ground', () => {
    const r = check('axe', '--dist', variant('axe-contrast', intoMain('<p style="color:#8f9399;background:#f3f3f0">Faint words</p>')));
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /violation color-contrast/);
  });
  test('fails faint text over a gradient, which axe itself leaves undecided', () => {
    const faint = '<p style="background:linear-gradient(#f3f3f0,#e9e9e5);color:#9a9ea4;padding:8px">Faint words on a gradient</p>';
    const r = check('axe', '--dist', variant('axe-gradient', intoMain(faint)));
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /contrast resolved BELOW 4\.5/);
  });
  test('exits 2 when there is no build to check', () => {
    assert.equal(check('axe', '--dist', join(work, 'nothing-here')).status, 2);
  });
});

describe('overflow check', () => {
  test('passes the real build (every 40 px from 320 to 1920)', () => {
    const r = check('overflow', '--dist', good, '--step', '40');
    assert.equal(r.status, 0, r.out);
  });
  test('fails a block wider than the screen', () => {
    const r = check('overflow', '--dist', variant('wide', intoMain('<div style="width:2000px;height:4px"></div>')), '--to', '700');
    assert.equal(r.status, 1, r.out);
  });
  test('fails a page that overflows only on the narrowest phones, and names those widths', () => {
    const r = check('overflow', '--dist', variant('narrow', intoMain('<div style="min-width:330px;height:4px"></div>')), '--to', '400');
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /10 of 81 widths overflow \(320-329\)/);
  });
  test('fails text that runs past the edge even when the page itself does not scroll sideways', () => {
    const fixed = '<p style="position:fixed;top:60px;left:280px;white-space:nowrap">This line runs off the right edge</p>';
    const r = check('overflow', '--dist', variant('fixed-text', intoMain(fixed)), '--to', '600');
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /outside: "This line runs off the right edge"/);
  });
});

describe('plate check', () => {
  test('passes the real build: a plate on arrival on every page at both sizes', () => {
    const r = check('plate', '--dist', good);
    assert.equal(r.status, 0, r.out);
  });
  test('fails a page with no plate', () => {
    const r = check('plate', '--dist', variant('no-plate', (h) => h.replaceAll(PLATE, '')));
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /no visible plate/);
  });
  test('fails a plate that is hidden', () => {
    const r = check('plate', '--dist', variant('hidden-plate', (h) => h.replace('</head>', '<style>.fk-plate{display:none}</style></head>')));
    assert.equal(r.status, 1, r.out);
  });
  test('fails a plate with different wording', () => {
    const r = check('plate', '--dist', variant('reworded', (h) => h.replaceAll('Demo · fictional client</p>', 'Demo - fictional client</p>')));
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /plate reads "Demo - fictional client"/);
  });
  test('fails a page where one plate passes and another is hidden', () => {
    const hidden = '<p class="fk-plate" role="note" style="visibility:hidden">Demo · fictional client</p>';
    const r = check('plate', '--dist', variant('second-plate-hidden', intoMain(hidden)));
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /FAIL \/ 1440x900: 2 plate\(s\).*plate is hidden/);
  });
  test('fails a plate that sits above the top of the page', () => {
    const above = '<p class="fk-plate" role="note" style="position:fixed;top:-60px;left:0">Demo · fictional client</p>';
    const r = check('plate', '--dist', variant('plate-above', (h) => h.replace(PLATE, above)));
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /plate sits above the top of the page \(-60\)/);
  });
  test('fails a page whose only plate is below the first screen', () => {
    const r = check('plate', '--dist', variant('footer-only', (h) => h.replace(PLATE, '')));
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /no plate within the first screen/);
  });
});

describe('claim-words check', () => {
  test('passes the real build, README, docs and test names', () => {
    const r = check('claims', '--dist', good);
    assert.equal(r.status, 0, r.out);
  });
  test('fails page text that claims a running demo', () => {
    const r = check('claims', '--dist', variant('claim-text', intoMain('<p>Live demo</p>')));
    assert.equal(r.status, 1, r.out);
  });
  test('fails a claim word in an attribute a screen reader reads', () => {
    const r = check('claims', '--dist', variant('claim-attr', intoMain('<span aria-label="Verified ledger">x</span>')));
    assert.equal(r.status, 1, r.out);
  });
  test('fails a claim word in a single-quoted attribute', () => {
    const r = check('claims', '--dist', variant('claim-attr-single', intoMain("<span aria-label='Verified ledger'>x</span>")));
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /Verified ledger/);
  });
  test('fails a claim word in the README or in a test name, and allows "to be measured"', () => {
    const root = join(work, 'root');
    mkdirSync(join(root, 'test'), { recursive: true });
    mkdirSync(join(root, 'docs'), { recursive: true });
    writeFileSync(join(root, 'README.md'), 'Load time: to be measured. Delivered olive lives.\n');
    assert.equal(check('claims', '--dist', good, '--root', root).status, 0);
    writeFileSync(join(root, 'README.md'), 'Results measured in CI.\n');
    assert.equal(check('claims', '--dist', good, '--root', root).status, 1);
    writeFileSync(join(root, 'README.md'), 'Load time: to be measured.\n');
    // Assembled so that this file's own source holds no test name with the word in it.
    const word = ['re', 'corded'].join('');
    writeFileSync(join(root, 'test', 'x.test.ts'), `te${'st'}('replays the ${word} run', () => {});\n`);
    assert.equal(check('claims', '--dist', good, '--root', root).status, 1);
  });
  test('reads text, titles and attributes, and skips markup, style and script', () => {
    assert.deepEqual(hits(pageText('<style>.live{}</style><p class="live">ok</p><script>live()</script>')), []);
    assert.equal(hits(pageText('<title>Live</title>')).length, 1);
    assert.equal(hits(pageText('<img alt="measured run">')).length, 1);
    assert.equal(hits(pageText('<p>&#76;ive</p>')).length, 1);
    assert.equal(hits(pageText("<span aria-label='Verified ledger'>x</span>")).length, 1);
    assert.equal(hits(pageText('<img src=a.png alt=measured>')).length, 1);
    assert.equal(hits(pageText(`<img alt="the team's ledger" title='a "live" run'>`)).length, 1);
    assert.deepEqual(testNames("test('a', () => {}); describe(\"b\", () => {}); it(`c`, () => {});"), ['a', 'b', 'c']);
  });
});

describe('Lighthouse summary', () => {
  const report = (over: { lcp?: number; cls?: number; tbt?: number; score?: number; formFactor?: string }): Report => ({
    lighthouseVersion: '13.8.0',
    finalDisplayedUrl: 'http://127.0.0.1/',
    configSettings: { formFactor: over.formFactor ?? 'mobile', throttlingMethod: 'simulate' },
    categories: { performance: { score: over.score ?? 1 }, accessibility: { score: 1 }, 'best-practices': { score: 1 } },
    audits: {
      'largest-contentful-paint': { numericValue: over.lcp ?? 800, displayValue: `${((over.lcp ?? 800) / 1000).toFixed(1)} s` },
      'cumulative-layout-shift': { numericValue: over.cls ?? 0, displayValue: String(over.cls ?? 0) },
      'total-blocking-time': { numericValue: over.tbt ?? 0, displayValue: `${over.tbt ?? 0} ms` },
      'first-contentful-paint': { numericValue: 800, displayValue: '0.8 s' },
      'speed-index': { numericValue: 800, displayValue: '0.8 s' },
    },
  });
  const dirWith = (name: string, reports: Report[]): string => {
    const dir = join(work, `lh-${name}`);
    mkdirSync(dir, { recursive: true });
    reports.forEach((r, i) => writeFileSync(join(dir, `hub-run${i + 1}.report.json`), JSON.stringify(r)));
    return dir;
  };
  const cli = (dir: string): number | null => spawnSync(process.execPath, ['checks/lhsummary.ts', dir], { cwd: ROOT, encoding: 'utf8' }).status;

  test('passes runs that meet every target, and prints them as Lighthouse shows them', () => {
    const dir = dirWith('good', [report({}), report({ tbt: 40 }), report({})]);
    assert.equal(cli(dir), 0);
    assert.match(summarise(dir).text, /hub median \(run \d\): score 100 {2}LCP 0\.8 s {2}CLS 0 {2}TBT 0 ms {2}targets met/);
  });
  test('fails a slow LCP, a layout shift or long blocking time', () => {
    assert.equal(cli(dirWith('lcp', [report({ lcp: 3100, score: 0.7 })])), 1);
    assert.equal(cli(dirWith('cls', [report({ cls: 0.25, score: 0.8 })])), 1);
    assert.equal(cli(dirWith('tbt', [report({ tbt: 350, score: 0.85 })])), 1);
  });
  test('fails a run that was not the mobile default', () => {
    assert.equal(cli(dirWith('desktop', [report({ formFactor: 'desktop' })])), 1);
  });
  test('judges the median run, so one slow outlier among five does not decide it', () => {
    const runs = [report({}), report({}), report({ lcp: 3100, score: 0.7 }), report({}), report({})];
    assert.equal(cli(dirWith('outlier', runs)), 0);
    assert.equal(median(runs.map((r, i) => readRun('hub', i + 1, r))).score, 100);
  });
});
