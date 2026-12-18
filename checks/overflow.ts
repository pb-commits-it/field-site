// Horizontal overflow on every page at every width from 320 to 1920 px (1 px steps by default): the page must not
// scroll sideways, and no visible text may sit past the left or right edge of the viewport. Widths under 600 px are
// emulated as a phone (mobile viewport, touch). Exit 1 if any page fails at any width.
// Usage: node checks/overflow.ts [--dist dir] [--json out.json] [--from 320] [--to 1920] [--step 1]
import type { Page } from 'puppeteer-core';
import { openPage, pagePaths, parseArgs, run, withSite, writeJSON } from './lib.ts';

interface Reading {
  width: number;
  scrollWidth: number;
  clientWidth: number;
  outside: string[];
}

function option(rest: string[], name: string, fallback: number): number {
  const i = rest.indexOf(`--${name}`);
  const v = i >= 0 ? Number(rest[i + 1]) : fallback;
  if (!Number.isInteger(v) || v <= 0) throw new Error(`--${name} needs a whole number`);
  return v;
}

async function measure(page: Page, width: number): Promise<Reading> {
  const r = await page.evaluate(() => {
    const de = document.documentElement;
    const vw = de.clientWidth;
    const outside: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || !n.textContent?.trim()) continue;
      if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      if (el.closest('.fk-sr-only, .fk-skip:not(:focus)')) continue; // clipped to 1 px or parked above the page on purpose
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const rect of range.getClientRects()) {
        if (rect.width > 0 && (rect.right > vw + 0.5 || rect.left < -0.5)) {
          outside.push(`"${n.textContent.trim().slice(0, 40)}" ${Math.round(rect.left)}..${Math.round(rect.right)}`);
          break;
        }
      }
    }
    return { scrollWidth: Math.max(de.scrollWidth, document.body.scrollWidth), clientWidth: vw, outside };
  });
  return { width, ...r };
}

/** Consecutive failing widths, as ranges: [320, 331] etc. */
const ranges = (widths: number[], step: number): string =>
  widths
    .reduce<number[][]>((acc, w) => {
      const last = acc.at(-1);
      if (last && w - (last.at(-1) ?? 0) === step) last.push(w);
      else acc.push([w]);
      return acc;
    }, [])
    .map((g) => (g.length > 1 ? `${g[0]}-${g.at(-1)}` : String(g[0])))
    .join(', ');

run(async () => {
  const { dist, json, rest } = parseArgs();
  const from = option(rest, 'from', 320);
  const to = option(rest, 'to', 1920);
  const step = option(rest, 'step', 1);
  const report: { page: string; widths: number; failing: Reading[] }[] = [];
  await withSite(dist, async (base, browser) => {
    for (const path of pagePaths(dist)) {
      const failing: Reading[] = [];
      let count = 0;
      for (const mobile of [true, false]) {
        const lo = mobile ? from : Math.max(from, 600);
        const hi = mobile ? Math.min(to, 599) : to;
        if (lo > hi) continue;
        const page = await openPage(browser, base + path, { width: lo, height: mobile ? 844 : 900, mobile });
        for (let w = lo; w <= hi; w += step) {
          await page.setViewport({ width: w, height: mobile ? 844 : 900, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
          const r = await measure(page, w);
          count++;
          if (r.scrollWidth > r.clientWidth || r.clientWidth !== w || r.outside.length > 0) failing.push(r);
        }
        await page.close();
      }
      report.push({ page: path, widths: count, failing });
      if (failing.length === 0) console.log(`PASS ${path}: ${count} widths from ${from} to ${to} px, no horizontal overflow`);
      else {
        console.log(`FAIL ${path}: ${failing.length} of ${count} widths overflow (${ranges(failing.map((f) => f.width), step)})`);
        const f = failing[0];
        if (f) console.log(`  at ${f.width}px: scrollWidth ${f.scrollWidth}, viewport ${f.clientWidth}${f.outside.length ? `; outside: ${f.outside.slice(0, 3).join('; ')}` : ''}`);
      }
    }
  });
  const failed = report.filter((r) => r.failing.length > 0).length;
  console.log(`${report.length} pages, ${report.reduce((n, r) => n + r.widths, 0)} page widths, ${failed} pages with overflow`);
  writeJSON(json, { from, to, step, report });
  return failed === 0;
});
