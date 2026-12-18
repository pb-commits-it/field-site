// Shared by the checks: arguments, the list of pages in a build, the loopback server and one headless Chrome.
// Checks run one at a time and each opens at most one browser, to keep resource use low.
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { serve } from '../scripts/serve.ts';

export const CHROME = process.env['CHROME_PATH'] ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const ROOT = fileURLToPath(new URL('../', import.meta.url));

/** The two sizes the brief names for page checks: a laptop and a phone. */
export const SIZES = [
  { name: '1440x900', width: 1440, height: 900, mobile: false },
  { name: '390x844', width: 390, height: 844, mobile: true },
] as const;
export type Size = (typeof SIZES)[number];

/** `--dist <dir>` (default dist/) and `--json <file>`. */
export function parseArgs(argv = process.argv.slice(2)): { dist: string; json: string | undefined; rest: string[] } {
  let dist = join(ROOT, 'dist');
  let json: string | undefined;
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? '';
    if (a === '--dist') dist = resolve(argv[++i] ?? '');
    else if (a === '--json') json = resolve(argv[++i] ?? '');
    else rest.push(a);
  }
  return { dist, json, rest };
}

/** Every page in a build, as URL paths: each index.html, the hub first. */
export function pagePaths(dist: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name === 'index.html') out.push(`/${relative(dist, dir).split(sep).join('/')}/`.replace(/\/+/g, '/'));
    }
  };
  walk(dist);
  if (out.length === 0) throw new Error(`no pages in ${dist}; run npm run build first`);
  return out.sort((a, b) => (a === '/' ? -1 : b === '/' ? 1 : a.localeCompare(b)));
}

export async function withSite<T>(dist: string, fn: (base: string, browser: Browser) => Promise<T>): Promise<T> {
  const site = await serve(dist);
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars'] });
  try {
    return await fn(site.url, browser);
  } finally {
    await browser.close();
    await site.close();
  }
}

export async function openPage(browser: Browser, url: string, size: { width: number; height: number; mobile: boolean }): Promise<Page> {
  const page = await browser.newPage();
  await page.setViewport({ width: size.width, height: size.height, deviceScaleFactor: 1, isMobile: size.mobile, hasTouch: size.mobile });
  const res = await page.goto(url, { waitUntil: 'load' });
  if (!res || res.status() !== 200) throw new Error(`${url} answered ${res?.status() ?? 'nothing'}`);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

export function writeJSON(file: string | undefined, data: unknown): void {
  if (file) writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}

/** Exit codes: 0 pass, 1 a page failed the check, 2 the check couldn't run. */
export function run(main: () => Promise<boolean>): void {
  main().then(
    (ok) => {
      process.exitCode = ok ? 0 : 1;
    },
    (err: unknown) => {
      console.error(`could not run: ${err instanceof Error ? err.message : String(err)}`);
      process.exitCode = 2;
    },
  );
}
