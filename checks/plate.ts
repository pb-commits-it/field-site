// "Demo · fictional client" on every page, at 1440x900 and 390x844. Each page needs a plate, styled by
// @field-kit/design, that reads exactly that text (field-kit's <field-demo-label> may add labels after it), is rendered and
// not hidden, sits inside the viewport's width, and starts within the first screen, so a visitor sees it on arrival.
// Every plate on a page has to hold up, not just one: a page fails if any plate is reworded, hidden, outside the
// viewport's width or above the top of the page. Exit 1 if any page fails at either size.
// Usage: node checks/plate.ts [--dist dir] [--json out.json]
import { PLATE_SELECTOR, PLATE_TEXT } from '../src/vendor/field-kit-design/src/index.ts';
import { SIZES, openPage, pagePaths, parseArgs, run, withSite, writeJSON } from './lib.ts';

run(async () => {
  const { dist, json } = parseArgs();
  const results: { page: string; size: string; ok: boolean; plates: number; onArrival: boolean; problems: string[] }[] = [];
  await withSite(dist, async (base, browser) => {
    for (const path of pagePaths(dist)) {
      for (const size of SIZES) {
        const page = await openPage(browser, base + path, size);
        const r = await page.evaluate(
          (selector: string, text: string) => {
            const problems: string[] = [];
            let good = 0;
            let onArrival = false;
            for (const el of document.querySelectorAll(selector)) {
              const t = (el.textContent ?? '').trim();
              const isElement = el.localName === 'field-demo-label';
              if (isElement ? !(t === text || t.startsWith(`${text} · `)) : t !== text) {
                problems.push(`plate reads "${t}"`);
                continue;
              }
              const r = el.getBoundingClientRect();
              const shown = el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && r.width > 0 && r.height > 0;
              if (!shown) {
                problems.push('plate is hidden');
                continue;
              }
              if (r.left < 0 || r.right > document.documentElement.clientWidth) {
                problems.push(`plate sits outside the viewport (${Math.round(r.left)}..${Math.round(r.right)})`);
                continue;
              }
              const top = r.top + window.scrollY; // from the top of the page
              if (top < 0) {
                problems.push(`plate sits above the top of the page (${Math.round(top)})`);
                continue;
              }
              good++;
              if (top < window.innerHeight) onArrival = true;
            }
            return { plates: good, onArrival, problems };
          },
          PLATE_SELECTOR,
          PLATE_TEXT,
        );
        await page.close();
        if (r.plates === 0) r.problems.push('no visible plate');
        else if (!r.onArrival) r.problems.push('no plate within the first screen');
        const ok = r.problems.length === 0;
        results.push({ page: path, size: size.name, ok, ...r });
        console.log(`${ok ? 'PASS' : 'FAIL'} ${path} ${size.name}: ${r.plates} plate(s) reading "${PLATE_TEXT}"${r.onArrival ? ', one on arrival' : ''}${r.problems.length ? `; ${r.problems.join('; ')}` : ''}`);
      }
    }
  });
  const failed = results.filter((r) => !r.ok);
  console.log(`${results.length} page states, ${failed.length} failing: every plate must read "${PLATE_TEXT}", show, and one must be on arrival`);
  writeJSON(json, { text: PLATE_TEXT, results });
  return failed.length === 0;
});
