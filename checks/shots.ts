// Screenshots of every page for a visual review: node checks/shots.ts [--dist dir] [out dir] (default .checks/shots).
// Not a pass/fail check.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ROOT, openPage, pagePaths, parseArgs, run, withSite } from './lib.ts';

const SHOT_SIZES = [
  { name: '1440', width: 1440, height: 900, mobile: false },
  { name: '390', width: 390, height: 844, mobile: true },
  { name: '320', width: 320, height: 700, mobile: true },
];

run(async () => {
  const { dist, rest } = parseArgs();
  const out = resolve(rest[0] ?? join(ROOT, '.checks/shots'));
  mkdirSync(out, { recursive: true });
  await withSite(dist, async (base, browser) => {
    for (const path of pagePaths(dist)) {
      for (const size of SHOT_SIZES) {
        const page = await openPage(browser, base + path, size);
        const name = `${path === '/' ? 'hub' : path.replaceAll('/', '')}-${size.name}`;
        await page.screenshot({ path: join(out, `${name}.png`) as `${string}.png` });
        await page.screenshot({ path: join(out, `${name}-full.png`) as `${string}.png`, fullPage: true });
        await page.close();
      }
    }
  });
  console.log(`screenshots in ${out}`);
  return true;
});
