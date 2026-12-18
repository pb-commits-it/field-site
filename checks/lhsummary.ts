// Reads Lighthouse JSON reports (<page>-run<N>.report.json) and prints every run's score, LCP, CLS and TBT exactly as
// Lighthouse displays them, then the median run by performance score. Exit 1 if the median run misses a target
// (LCP <= 2.5 s, CLS <= 0.1, TBT <= 200 ms) or a report wasn't Lighthouse's mobile default: mobile form factor with
// simulated throttling. Usage: node checks/lhsummary.ts <dir> [--md]
import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TARGETS = { lcpMs: 2500, cls: 0.1, tbtMs: 200 } as const;

interface Audit {
  displayValue?: string;
  numericValue?: number;
}
export interface Report {
  lighthouseVersion: string;
  finalDisplayedUrl: string;
  configSettings: { formFactor: string; throttlingMethod: string };
  categories: Record<string, { score: number | null } | undefined>;
  audits: Record<string, Audit | undefined>;
}

export interface Run {
  page: string;
  run: number;
  url: string;
  score: number;
  lcp: string;
  cls: string;
  tbt: string;
  fcp: string;
  si: string;
  lcpMs: number;
  clsValue: number;
  tbtMs: number;
  a11y: number | null;
  bestPractices: number | null;
  mobileDefault: boolean;
  version: string;
}

export function readRun(page: string, run: number, r: Report): Run {
  const a = (id: string): Audit => r.audits[id] ?? {};
  const score = (id: string): number | null => {
    const s = r.categories[id]?.score;
    return s === undefined || s === null ? null : Math.round(s * 100);
  };
  return {
    page,
    run,
    url: r.finalDisplayedUrl,
    score: score('performance') ?? 0,
    lcp: a('largest-contentful-paint').displayValue ?? '?',
    cls: a('cumulative-layout-shift').displayValue ?? '?',
    tbt: a('total-blocking-time').displayValue ?? '?',
    fcp: a('first-contentful-paint').displayValue ?? '?',
    si: a('speed-index').displayValue ?? '?',
    lcpMs: a('largest-contentful-paint').numericValue ?? Infinity,
    clsValue: a('cumulative-layout-shift').numericValue ?? Infinity,
    tbtMs: a('total-blocking-time').numericValue ?? Infinity,
    a11y: score('accessibility'),
    bestPractices: score('best-practices'),
    mobileDefault: r.configSettings.formFactor === 'mobile' && r.configSettings.throttlingMethod === 'simulate',
    version: r.lighthouseVersion,
  };
}

export const meets = (r: Run): boolean => r.lcpMs <= TARGETS.lcpMs && r.clsValue <= TARGETS.cls && r.tbtMs <= TARGETS.tbtMs;

/** The median run by performance score (Lighthouse's own way of picking a representative run), ties by TBT. */
export function median(runs: Run[]): Run {
  const sorted = [...runs].sort((x, y) => x.score - y.score || x.tbtMs - y.tbtMs);
  const m = sorted[Math.floor(sorted.length / 2)];
  if (!m) throw new Error('no runs');
  return m;
}

export function summarise(dir: string, md = false): { ok: boolean; text: string } {
  const pages = new Map<string, Run[]>();
  for (const f of readdirSync(dir)) {
    const m = /^(.+)-run(\d+)\.report\.json$/.exec(f);
    if (!m?.[1] || !m[2]) continue;
    const run = readRun(m[1], Number(m[2]), JSON.parse(readFileSync(join(dir, f), 'utf8')) as Report);
    pages.set(m[1], [...(pages.get(m[1]) ?? []), run]);
  }
  if (pages.size === 0) throw new Error(`no Lighthouse reports in ${dir}`);
  let ok = true;
  const out: string[] = [];
  for (const [page, runs] of pages) {
    runs.sort((x, y) => x.run - y.run);
    const mid = median(runs);
    const allMobile = runs.every((r) => r.mobileDefault);
    const pass = allMobile && meets(mid);
    ok &&= pass;
    const first = runs[0];
    if (md) {
      out.push(`**${page}** (${first?.url}), Lighthouse ${first?.version}, mobile form factor, simulated throttling: ${allMobile ? 'yes' : 'NO'}`, '');
      out.push('| Run | Performance | LCP | CLS | TBT | FCP | Speed Index | Accessibility | Best practices |', '|---|---|---|---|---|---|---|---|---|');
      for (const r of runs) out.push(`| ${r.run}${r === mid ? ' (median)' : ''} | ${r.score} | ${r.lcp} | ${r.cls} | ${r.tbt} | ${r.fcp} | ${r.si} | ${r.a11y} | ${r.bestPractices} |`);
      out.push('', `Median run ${mid.run}: score ${mid.score}, LCP ${mid.lcp}, CLS ${mid.cls}, TBT ${mid.tbt}. Targets ${pass ? 'met' : 'NOT met'}. Runs meeting every target: ${runs.filter(meets).length} of ${runs.length}.`, '');
    } else {
      for (const r of runs) out.push(`${page} run ${r.run}: score ${r.score}  LCP ${r.lcp}  CLS ${r.cls}  TBT ${r.tbt}  FCP ${r.fcp}  SI ${r.si}  a11y ${r.a11y}  bp ${r.bestPractices}${r.mobileDefault ? '' : '  NOT MOBILE DEFAULT'}`);
      out.push(`${page} median (run ${mid.run}): score ${mid.score}  LCP ${mid.lcp}  CLS ${mid.cls}  TBT ${mid.tbt}  ${pass ? 'targets met' : 'TARGETS NOT MET'}; runs meeting every target ${runs.filter(meets).length}/${runs.length}`);
    }
  }
  return { ok, text: out.join('\n') };
}

// Compare real paths: import.meta.url has symlinks resolved, and argv[1] may not.
if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  try {
    if (!dir) throw new Error('usage: node checks/lhsummary.ts <dir> [--md]');
    const { ok, text } = summarise(dir, process.argv.includes('--md'));
    console.log(text);
    process.exitCode = ok ? 0 : 1;
  } catch (err) {
    console.error(`could not run: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 2;
  }
}
