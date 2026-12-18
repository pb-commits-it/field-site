# field-site

The front page of the field deployment portfolio, `field.drbee.me/`, and the landing pages of its five engagements. Every client on these pages is fictional, and every page says so with the plate "Demo · fictional client".

## What the hub is

- **`/`** lists twelve projects across five fictional clients. Project 07, the durable approval gate for Cotter & Key, is the one with a demo; its row and the button above the list lead to `/support/durable-approval-gate/`. The other eleven are planned, and they appear as plain rows with nothing to press.
- **`/support/`, `/claims/`, `/plant/`, `/bank/` and `/scoping/`** each introduce one client's engagement and list its projects, saying which has a demo and which are planned.

The hub uses the `field` identity: ink and paper with one red signal line, a vernier mark, and each client's own mark and colours below the hub bar. The look comes from field-kit's design package, `@field-kit/design`, vendored into this repository.

## What's planned

- The other eleven projects, one at a time, in the order the hub's scale shows: 07, 10, 12, 09, 06, 03, 08, 05, 04, 01, 02, 11. A project's row becomes a link when its demo exists.
- Deployment. Nothing here is on a server. The pages go up only when deployment is decided, together with project 07, and this repository holds no deployment configuration.

## Build it

You need Node 24.8.0 (see `.node-version`). A clone builds on its own:

```sh
npm ci --ignore-scripts   # the build and check tools, without running install scripts
npm run build             # writes dist/
npm run preview           # serves dist/ at http://127.0.0.1:4173/
```

In a preview of this repository alone, `/support/durable-approval-gate/` answers 404: project 07's pages come from the `durable-approval-gate` repository, and the two share one host only when deployed (ADR 006 of the platform architecture).

`@field-kit/design` is vendored from field-kit `main` at commit `4c93048830f04846f525746f1b6e765e60431bca`. The files the pages use (five stylesheets, the two fonts they set with their licence texts and `SOURCES.json`, and the package's TypeScript sources) are byte-for-byte copies in `src/vendor/field-kit-design/`. `VENDORED.json` there names the commit and each file's SHA-256, and `npm test` fails if a copy changes or a file appears that it doesn't list. To take a newer design, run `npm run vendor -- <field-kit repository> <commit>` and commit what it writes.

## Check it

| Command | What it checks | Fails when |
|---|---|---|
| `npm run lint` | ESLint 10.17.0 with the recommended JavaScript and TypeScript rules, over everything but the build, the dependencies and the vendored design files | any rule fails |
| `npm test` | The build's files, rows, counts and links; the vendored design files against `VENDORED.json`; each check below against the real build and against a copy with one defect | any test fails |
| `npm run check:claims` | The honesty rule's claim words in page text and attributes, this README, `docs/` and test names | any appears (the agreed "to be measured" is allowed) |
| `npm run check:plate` | "Demo · fictional client" on every page at 1440×900 and 390×844 | a page has no visible plate in its first screen, or any plate on it is reworded, hidden, wider than the screen or above the top of the page |
| `npm run check:axe` | axe-core, WCAG 2.0 to 2.2 A and AA plus best practice, on every page at both sizes | any violation, or undecided text contrast under 4.5:1 |
| `npm run check:overflow` | Every page at every width from 320 to 1920 px | the page scrolls sideways or text sits past the edge |
| `npm run check:lighthouse` | Lighthouse on `/`, mobile form factor, default simulated throttling, five runs | the median run misses LCP 2.5 s, CLS 0.1 or TBT 200 ms |

`npm run check` builds, lints, typechecks and runs everything but Lighthouse, one check after another. Run Lighthouse on its own, with nothing else using the machine. Every check exits 0 when the pages pass, 1 when one fails and 2 when it couldn't run, and serves the build from `127.0.0.1` only. The browser checks use the Chrome or Chromium at `CHROME_PATH`, or else the first one installed at the standard macOS and Linux paths listed in `checks/lib.ts`. When there is none, or Chrome can't start, they exit 2 and say why.

## How it's made

The pages are TypeScript functions that return HTML. `scripts/build.ts` runs them with Node and writes plain files: each page carries its CSS inline, preloads the two fonts it sets, and ships no script. Every number a page prints is counted from `src/data.ts`. The reasons are in [`docs/adr/`](docs/adr/).

## Licence

The code is MIT-licensed (`LICENSE`). The fonts the pages use come from field-kit's design package and keep their own licence, the SIL Open Font License 1.1; the licence texts sit beside the fonts in `src/vendor/field-kit-design/fonts/licenses/`.
