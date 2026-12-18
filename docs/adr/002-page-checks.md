# 002 · Page checks that fail loudly

Status: proposed, on branch `slice/09-hub`.

## Context

The portfolio's honesty rule says that a page claims only what a visitor can check, that every number agrees with every other, that anything which looks interactive works, and that every page carries "Demo · fictional client". The pages must also be accessible and fast on a phone. A check that prints a failure and still exits 0 hides it, so each check here has to fail on a bad page, and a test has to show that it does.

## Decision

Five checks in `checks/`, each a Node script that serves a build from `127.0.0.1` on a free port and exits 0 on pass, 1 on a failing page and 2 when it can't run:

1. **axe-core** 4.14.1 on every page at 1440×900 and 390×844, with the WCAG 2.0, 2.1 and 2.2 A and AA rules and best practice. Any violation fails. Where axe can't decide a text contrast, as for the plate's lettering over its gradient, the check reads the rendered text colour and every colour stop behind it, and fails below 4.5:1.
2. **Overflow** at every width from 320 to 1920 px, one pixel apart, phones emulated below 600 px. The page must not scroll sideways, and no visible text may sit past either edge.
3. **The plate**: each page at both sizes needs a visible plate reading exactly "Demo · fictional client", inside the viewport's width, starting within the first screen. Every plate on the page has to pass, not only the first, and none may sit above the top of the page.
4. **Claim words**: none of the four words the honesty rule reserves for checkable evidence may appear in page text or read-out attributes, the README, `docs/` or test names, because nothing here has evidence of that kind yet. The agreed "to be measured" is allowed. The words are listed in `checks/claims.ts`.
5. **Lighthouse** 13.8.0 on `/` with its defaults (mobile form factor, simulated throttling), five runs one after another, each in a fresh Chrome. `checks/lhsummary.ts` prints every run as Lighthouse shows it and fails if the median run misses LCP 2.5 s, CLS 0.1 or TBT 200 ms, or if a report wasn't the mobile default.

`test/checks.test.ts` runs each check on the real build and on a copy of it with one defect added: an image with no text alternative, faint text on a flat ground and on a gradient, a block wider than the screen, a block that overflows only below 330 px, text fixed past the edge, a missing, hidden, reworded or below-the-fold plate, a hidden second plate, a plate above the top of the page, a claim word in text, in an attribute in double quotes, single quotes or none, in the README and in a test name, and Lighthouse reports with a slow LCP, a layout shift, long blocking time or a desktop run.

## Consequences

- Runs are kept serial to bound resource use: the checks run one at a time, each with at most one browser, and Lighthouse runs alone (`npm run check:lighthouse`, outside `npm run check`). `npm test` runs its files one at a time for the same reason.
- Lighthouse also runs in hosted CI, as the `lighthouse` job in `.github/workflows/ci.yml`: on `ubuntu-22.04`, after `npm run build`, five runs with `CHROME_PATH=/usr/bin/google-chrome`, its JSON reports and `summary.md` kept as the job's `lighthouse` artifact even when it fails. The job is advisory: it is not one of the branch rules' required checks, so a miss shows on the pull request without blocking the merge. Scores quoted anywhere come only from that artifact, never typed in by hand; until a run exists, the targets stay "to be measured".
- When a project gets a demo a visitor can check, the claim-words rule needs an allowance tied to that evidence; until then it allows none.
- The checks use the Chrome or Chromium at `CHROME_PATH`, or else the first one at the standard macOS and Linux install paths. The server and the browser close on every way out of a check, so a check that can't start exits 2 at once rather than waiting.
