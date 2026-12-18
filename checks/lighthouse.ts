// Lighthouse on the hub at / with its defaults: mobile form factor and simulated throttling. Runs one after another,
// each in a fresh headless Chrome, with nothing else running, then summarises them (checks/lhsummary.ts) and exits
// with the summary's code. Reports go to .checks/lighthouse/ unless --out says otherwise.
// Usage: node checks/lighthouse.ts [--dist dir] [--runs 5] [--path /] [--out dir]
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { serve } from '../scripts/serve.ts';
import { ROOT, chromePath, parseArgs, run } from './lib.ts';
import { summarise } from './lhsummary.ts';

const opt = (rest: string[], name: string): string | undefined => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : undefined;
};

run(async () => {
  const { dist, rest } = parseArgs();
  const runs = Number(opt(rest, 'runs') ?? 5);
  const path = opt(rest, 'path') ?? '/';
  const out = resolve(opt(rest, 'out') ?? join(ROOT, '.checks/lighthouse'));
  if (!Number.isInteger(runs) || runs < 1) throw new Error('--runs needs a whole number');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const name = path === '/' ? 'hub' : path.replaceAll('/', '');
  const chromeAt = chromePath();
  const site = await serve(dist);
  try {
    for (let i = 1; i <= runs; i++) {
      const chrome = await chromeLauncher.launch({ chromePath: chromeAt, chromeFlags: ['--headless=new'] });
      try {
        const result = await lighthouse(`${site.url}${path}`, {
          port: chrome.port,
          output: 'json',
          logLevel: 'error',
          onlyCategories: ['performance', 'accessibility', 'best-practices'],
        });
        if (!result || typeof result.report !== 'string') throw new Error('Lighthouse returned no report');
        writeFileSync(join(out, `${name}-run${i}.report.json`), result.report);
      } finally {
        chrome.kill();
      }
    }
  } finally {
    await site.close();
  }
  const { ok, text } = summarise(out);
  console.log(text);
  writeFileSync(join(out, 'summary.md'), summarise(out, true).text);
  return ok;
});
