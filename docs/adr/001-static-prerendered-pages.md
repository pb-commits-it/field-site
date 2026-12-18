# 001 · Static, prerendered pages with no client script

Status: proposed, on branch `slice/09-hub`.

## Context

ADR 006 of the platform architecture gives `field-site` six static entry points on `field.drbee.me`: the hub at `/` and the engagement pages `/support/`, `/claims/`, `/plant/`, `/bank/` and `/scoping/`. Each project's own pages sit under its engagement and come from its own repository. The hub is the portfolio's front door, so it has to be fast on a phone, and it has nothing to compute in the browser.

## Decision

- **Prerender everything.** Pages are TypeScript functions in `src/` that return HTML strings. `scripts/build.ts` runs them under Node 24.8.0, which strips the types itself, and writes `dist/`: six `index.html` files, the favicon and the fonts. Node is a build tool here, never a server runtime.
- **No client script and no framework.** Nothing on these pages needs one: the rows, links and hub bar are plain HTML. A bundler isn't needed either, so there is no Vite step.
- **CSS inline, fonts preloaded.** Each page carries its CSS (the `@field-kit/design` stylesheets, then `src/styles/site.css`, comments and indentation stripped) in one `<style>` element, so nothing blocks the first paint. Only the two faces the pages set ship: Instrument Sans and Martian Mono, preloaded and shown with `font-display: swap`. The build drops the kit's other `@font-face` rules so no page names a file it doesn't have.
- **Counted, not typed.** `src/data.ts` lists the clients, engagements and projects. Every count on a page ("Eleven other projects", "All 12 projects", "Both projects are planned") is computed from it, and the build stops if the demos change in a way the copy doesn't cover.
- **Only working things look interactive.** Project 07's row and the button above the list link to its demo. Planned projects are plain rows with no link, button or hover state. The client names on the hub link to their engagement pages.
- **Reproducible output.** Two builds give the same bytes; the build replaces only a folder that carries its own marker file.
- **The design package, vendored.** The `@field-kit/design` files the pages use are byte-for-byte copies from field-kit `main` at commit `4c93048830f04846f525746f1b6e765e60431bca`, in `src/vendor/field-kit-design/`. `VENDORED.json` names the commit and each file's SHA-256, and a test fails if a copy changes or an unlisted file appears. The pages run the package's TypeScript sources directly, as they run their own, so a clone needs nothing beside it to build.

## Consequences

- Changing copy or a project's state means editing `src/data.ts` or `src/pages.ts` and rebuilding; there is no content system.
- `/support/durable-approval-gate/` is served by project 07's repository, so a local preview of this one answers 404 there. The link test allows exactly that one path.
- The design changes here only when someone runs `npm run vendor` against a field-kit commit and commits the copies; an edit to a copy fails `npm test`.
- The local server serves files uncompressed, which makes the Lighthouse runs a slightly harder case than a host that compresses text.
