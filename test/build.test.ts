import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { after, before, test } from 'node:test';
import { JSDOM } from 'jsdom';
import { PLATE_TEXT, cssVars } from '../src/vendor/field-kit-design/src/index.ts';
import { MARKER, build } from '../scripts/build.ts';
import { BUILD_ORDER, ENGAGEMENTS, PROJECTS, capitalise, clientName, countWord, pad, projectPath, projectsOf } from '../src/data.ts';
import { engagementStatus } from '../src/pages.ts';

let out = '';
const doc = (path: string): Document => new JSDOM(readFileSync(join(out, path, 'index.html'), 'utf8')).window.document;
const text = (d: Document): string => (d.body.textContent ?? '').replace(/\s+/g, ' ');
const PAGES = ['/', ...ENGAGEMENTS.map((e) => `/${e.slug}/`)];
const DEMO = PROJECTS.find((p) => p.status === 'demo');
/** The one link this repo doesn't serve: project 07's own pages belong to the durable-approval-gate repo (ADR 006). */
const OTHER_REPO = DEMO ? projectPath(DEMO) : '';

before(() => {
  out = mkdtempSync(join(tmpdir(), 'field-site-build-'));
  build(out);
});
after(() => rmSync(out, { recursive: true, force: true }));

test('the build writes the six entry points ADR 006 gives field-site, the favicon and two fonts, and nothing else', () => {
  const files: string[] = [];
  const walk = (dir: string): void => {
    for (const n of readdirSync(dir)) {
      const p = join(dir, n);
      if (statSync(p).isDirectory()) walk(p);
      else files.push(relative(out, p).split(sep).join('/'));
    }
  };
  walk(out);
  assert.deepEqual(files.sort(), [
    MARKER,
    'bank/index.html',
    'claims/index.html',
    'favicon.svg',
    'fonts/instrument-sans-var.woff2',
    'fonts/martian-mono-var.woff2',
    'index.html',
    'plant/index.html',
    'scoping/index.html',
    'support/index.html',
  ]);
});

test('two builds give the same bytes', () => {
  const again = mkdtempSync(join(tmpdir(), 'field-site-build-'));
  try {
    const a = build(again).map((f) => `${f.file} ${f.sha256}`);
    const b = build(out).map((f) => `${f.file} ${f.sha256}`);
    assert.deepEqual(a, b);
  } finally {
    rmSync(again, { recursive: true, force: true });
  }
});

test('the build only replaces a folder it wrote', () => {
  const other = mkdtempSync(join(tmpdir(), 'field-site-other-'));
  try {
    writeFileSync(join(other, 'keep.txt'), 'not a build\n');
    assert.throws(() => build(other), /holds files this build didn't write/);
    assert.ok(existsSync(join(other, 'keep.txt')));
  } finally {
    rmSync(other, { recursive: true, force: true });
  }
});

test('every page is a complete document with no script, one h1 and the plate in its hub bar', () => {
  for (const path of PAGES) {
    const html = readFileSync(join(out, path, 'index.html'), 'utf8');
    const d = doc(path);
    assert.equal(d.documentElement.lang, 'en', path);
    assert.ok(d.title.endsWith('· field'), path);
    assert.ok(d.querySelector('meta[name=viewport]'), path);
    assert.ok(d.querySelector('meta[name=description]')?.getAttribute('content')?.startsWith('Demo · fictional client.'), path);
    assert.equal(d.querySelectorAll('script').length, 0, `${path} ships script`);
    assert.doesNotMatch(html, /\son[a-z]+\s*=/i, `${path} has an inline event handler`);
    assert.equal(d.querySelectorAll('h1').length, 1, path);
    assert.ok((d.querySelector('h1')?.textContent ?? '').trim().length > 0, `${path} h1 has text`);
    assert.equal(d.querySelector('header.fk-hub-bar .fk-plate')?.textContent, PLATE_TEXT, path);
    assert.equal(d.querySelector('footer .fk-plate')?.textContent, PLATE_TEXT, path);
  }
});

test('the hub lists all twelve projects once each, grouped by the five clients, in build order', () => {
  const d = doc('/');
  const groups = [...d.querySelectorAll('section.pgroup')];
  assert.deepEqual(
    groups.map((g) => g.querySelector('.pgroup-h a')?.textContent),
    ENGAGEMENTS.map((e) => clientName(e.client)),
  );
  const numbers = [...d.querySelectorAll('.prow-no')].map((n) => n.textContent);
  assert.equal(numbers.length, PROJECTS.length);
  assert.deepEqual([...numbers].sort(), PROJECTS.map((p) => pad(p.no)).sort());
  for (const e of ENGAGEMENTS) {
    const g = d.querySelector(`section.client-${e.client}`);
    assert.deepEqual([...(g?.querySelectorAll('.prow-no') ?? [])].map((n) => n.textContent), projectsOf(e.client).map((p) => pad(p.no)));
  }
  assert.deepEqual([...d.querySelectorAll('.rule-labels li')].map((li) => li.textContent), BUILD_ORDER.map(pad));
  assert.deepEqual([...d.querySelectorAll('.rule-labels li.is-on')].map((li) => li.textContent), [pad(DEMO?.no ?? 0)]);
});

test('only the demo is a link; planned projects are plain rows with nothing to press', () => {
  for (const path of PAGES) {
    const d = doc(path);
    for (const row of d.querySelectorAll('li.prow')) {
      const no = Number(row.querySelector('.prow-no')?.textContent);
      const p = PROJECTS.find((x) => x.no === no);
      assert.ok(p, `${path}: row ${no}`);
      if (p.status === 'demo') {
        assert.equal(row.querySelector('a')?.getAttribute('href'), projectPath(p));
        assert.ok(row.classList.contains('prow-open'));
      } else {
        assert.equal(row.querySelectorAll('a, button, input, [tabindex], [role=button], [role=link]').length, 0, `${path}: planned row ${no}`);
        assert.ok(!row.classList.contains('prow-open'));
        assert.match(row.textContent ?? '', /Planned:/, `${path}: row ${no} says it is planned`);
      }
    }
  }
});

test('every count the pages print matches the project list', () => {
  const planned = PROJECTS.filter((p) => p.status === 'planned').length;
  const hub = text(doc('/'));
  assert.ok(hub.includes(`${capitalise(countWord(planned))} other projects are planned across ${countWord(ENGAGEMENTS.length)} fictional clients.`));
  assert.equal(PROJECTS.length - planned, 1);
  for (const path of PAGES) {
    const d = doc(path);
    const t = text(d);
    assert.ok(t.includes(`All ${PROJECTS.length} projects`), `${path} bar and footer`);
    assert.ok(t.includes(`${capitalise(countWord(ENGAGEMENTS.length))} fictional clients, ${countWord(PROJECTS.length)} projects.`), `${path} footer`);
    assert.equal(d.querySelector('a.fk-hub-home')?.getAttribute('aria-label'), `field: all ${PROJECTS.length} projects`);
  }
  for (const e of ENGAGEMENTS) {
    const d = doc(`/${e.slug}/`);
    const rows = [...d.querySelectorAll('li.prow')];
    const projects = projectsOf(e.client);
    assert.equal(rows.length, projects.length, e.slug);
    assert.equal(d.querySelector('.eng-status')?.textContent, engagementStatus(projects));
    assert.equal(rows.filter((r) => r.classList.contains('prow-open')).length, projects.filter((p) => p.status === 'demo').length);
  }
});

test('the engagement status line reads right for every mix of demos and planned projects', () => {
  const p = (no: number, status: 'demo' | 'planned') => ({ no, title: 't', client: 'a' as const, repo: 'r', status, plan: 'p' });
  assert.equal(engagementStatus([p(7, 'demo'), p(10, 'planned'), p(12, 'planned')]), 'Project 07 has a demo. The other two are planned.');
  assert.equal(engagementStatus([p(7, 'demo'), p(10, 'planned')]), 'Project 07 has a demo. The other one is planned.');
  assert.equal(engagementStatus([p(1, 'planned'), p(2, 'planned')]), 'Both projects are planned; neither has a demo yet.');
  assert.equal(engagementStatus([p(3, 'planned'), p(6, 'planned'), p(8, 'planned')]), 'All three projects are planned; none has a demo yet.');
  assert.equal(engagementStatus([p(11, 'planned')]), 'Its project is planned; it has no demo yet.');
});

test('every internal link leads to a page this repo builds, except project 07, which its own repo serves', () => {
  const targets = new Set<string>();
  for (const path of PAGES) {
    for (const a of doc(path).querySelectorAll('a[href]')) targets.add(a.getAttribute('href') ?? '');
  }
  for (const href of targets) {
    if (href.startsWith('#')) {
      assert.equal(href, '#main');
      continue;
    }
    assert.ok(href.startsWith('/') && !href.startsWith('//'), `${href} leaves the site`);
    if (href === OTHER_REPO) continue;
    assert.ok(existsSync(join(out, href, href.endsWith('/') ? 'index.html' : '')), `${href} has no page`);
  }
  assert.ok(targets.has(OTHER_REPO));
  assert.equal(OTHER_REPO, '/support/durable-approval-gate/');
});

test('every font and icon a page names is in the build, and the CSS uses only declared token variables', () => {
  for (const path of PAGES) {
    const html = readFileSync(join(out, path, 'index.html'), 'utf8');
    const urls = [...html.matchAll(/url\('([^']+)'\)/g), ...html.matchAll(/<link[^>]+href="([^"]+)"/g)].map((m) => m[1] ?? '');
    assert.ok(urls.length >= 5, path);
    for (const u of urls) assert.ok(existsSync(join(out, u)), `${path} names ${u}`);
    const css = /<style>([\s\S]*)<\/style>/.exec(html)?.[1] ?? '';
    const declared = new Set([...Object.keys(cssVars), ...[...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1])]);
    for (const m of css.matchAll(/var\((--[a-z0-9-]+)/g)) assert.ok(declared.has(m[1]), `${path} uses undeclared ${m[1]}`);
  }
  const site = readFileSync(new URL('../src/styles/site.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.deepEqual(site.match(/#[0-9a-f]{3,8}\b/gi) ?? [], [], 'site.css takes every colour from the tokens');
});
