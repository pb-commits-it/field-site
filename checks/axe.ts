// axe-core on every page at 1440x900 and 390x844: WCAG 2.0, 2.1 and 2.2 A and AA rules plus best practice.
// Exit 1 on any violation of any impact. Where axe can't decide a text contrast ("incomplete", as for text over a
// gradient), the check reads the rendered text colour and every colour stop of the background behind it, and fails
// that text if any stop gives less than 4.5:1. Other incomplete results are listed for a person to look at.
// Usage: node checks/axe.ts [--dist dir] [--json out.json]
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { contrastRatio } from '../src/vendor/field-kit-design/src/index.ts';
import type { Page } from 'puppeteer-core';
import { SIZES, openPage, pagePaths, parseArgs, run, withSite, writeJSON } from './lib.ts';

const require = createRequire(import.meta.url);
const AXE_SOURCE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const AXE_VERSION = (JSON.parse(readFileSync(require.resolve('axe-core/package.json'), 'utf8')) as { version: string }).version;
export const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

interface Finding {
  id: string;
  impact: string | null;
  help: string;
  nodes: string[];
}

interface Resolved {
  node: string;
  text: string;
  backgrounds: string[];
  ratio: number;
}

const hex = (rgb: string): string => {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(rgb);
  if (!m) throw new Error(`unreadable colour ${rgb}`);
  if (m[4] !== undefined && Number(m[4]) < 1) throw new Error(`translucent colour ${rgb}`);
  return `#${[m[1], m[2], m[3]].map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`;
};

/** The text colour of each node and the colours of the first opaque background behind it, stops of a gradient included. */
async function resolveContrast(page: Page, selectors: string[]): Promise<Resolved[]> {
  const raw = await page.evaluate((sels: string[]) => {
    return sels.map((sel) => {
      const el = document.querySelector(sel);
      if (!el) return { node: sel, text: '', backgrounds: [] as string[] };
      const text = getComputedStyle(el).color;
      for (let n: Element | null = el; n; n = n.parentElement) {
        const cs = getComputedStyle(n);
        const stops = cs.backgroundImage.match(/rgba?\([^)]*\)/g);
        if (cs.backgroundImage !== 'none' && stops) return { node: sel, text, backgrounds: stops };
        if (!/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor)) return { node: sel, text, backgrounds: [cs.backgroundColor] };
      }
      return { node: sel, text, backgrounds: ['rgb(255, 255, 255)'] };
    });
  }, selectors);
  return raw.map((r) => {
    if (!r.text || r.backgrounds.length === 0) return { ...r, ratio: 0 };
    const fg = hex(r.text);
    return { ...r, ratio: Math.min(...r.backgrounds.map((b) => contrastRatio(fg, hex(b)))) };
  });
}

run(async () => {
  const { dist, json } = parseArgs();
  const results: { page: string; size: string; violations: Finding[]; incomplete: Finding[]; resolved: Resolved[] }[] = [];
  await withSite(dist, async (base, browser) => {
    for (const path of pagePaths(dist)) {
      for (const size of SIZES) {
        const page = await openPage(browser, base + path, size);
        await page.evaluate(AXE_SOURCE);
        const r = await page.evaluate(async (tags: string[]) => {
          const axe = (window as unknown as { axe: { run: (ctx: Document, o: object) => Promise<Record<string, unknown[]>> } }).axe;
          const res = await axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations', 'incomplete'] });
          const slim = (v: unknown): Finding => {
            const x = v as { id: string; impact: string | null; help: string; nodes: { target: string[] }[] };
            return { id: x.id, impact: x.impact, help: x.help, nodes: x.nodes.map((n) => n.target.join(' ')) };
          };
          return { violations: (res['violations'] ?? []).map(slim), incomplete: (res['incomplete'] ?? []).map(slim) };
        }, TAGS);
        const contrastNodes = r.incomplete.filter((v) => v.id === 'color-contrast').flatMap((v) => v.nodes);
        const resolved = await resolveContrast(page, contrastNodes);
        await page.close();
        const low = resolved.filter((x) => x.ratio < 4.5);
        results.push({ page: path, size: size.name, ...r, resolved });
        const status = r.violations.length === 0 && low.length === 0 ? 'PASS' : 'FAIL';
        console.log(`${status} ${path} ${size.name}: ${r.violations.length} violations, ${r.incomplete.length} incomplete`);
        for (const v of r.violations) console.log(`  violation ${v.id} (${v.impact ?? 'n/a'}): ${v.help} at ${v.nodes.join(', ')}`);
        for (const v of r.incomplete.filter((x) => x.id !== 'color-contrast')) console.log(`  incomplete ${v.id}: ${v.help} at ${v.nodes.length} node(s)`);
        for (const x of resolved) console.log(`  contrast resolved ${x.ratio < 4.5 ? 'BELOW 4.5' : 'ok'} ${x.ratio.toFixed(2)}:1 ${x.node}`);
      }
    }
  });
  const violations = results.reduce((n, r) => n + r.violations.length, 0);
  const resolved = results.flatMap((r) => r.resolved);
  const low = resolved.filter((x) => x.ratio < 4.5);
  const lowest = resolved.length ? Math.min(...resolved.map((x) => x.ratio)).toFixed(2) : 'n/a';
  console.log(`axe-core ${AXE_VERSION}: ${violations} violations across ${results.length} page states`);
  console.log(`text contrast axe left undecided: ${resolved.length} nodes resolved, ${low.length} below 4.5:1, lowest ${lowest}:1`);
  writeJSON(json, { axe: AXE_VERSION, tags: TAGS, results });
  return violations === 0 && low.length === 0;
});
