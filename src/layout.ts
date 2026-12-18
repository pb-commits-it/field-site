// The shell every page shares: head, the field hub bar (from @field-kit/design), main content and the footer.
import { color, escapeHTML, fieldLogoSVG, hubBarHTML, plateHTML } from './vendor/field-kit-design/src/index.ts';
import { ENGAGEMENTS, PROJECTS, capitalise, clientName, countWord } from './data.ts';

export interface Page {
  /** URL path, ending in a slash. */
  path: string;
  title: string;
  description: string;
  /** Where you are, for the hub bar's crumbs. */
  crumbs: string[];
  /** Whether this is the hub itself, for the bar's current link. */
  isHub: boolean;
  main: string;
}

export interface Assets {
  /** The page CSS, inlined into every page. */
  css: string;
  /** Font files to preload, as URL paths. */
  preload: string[];
}

const projectCount = PROJECTS.length;

function hubBar(page: Page): string {
  return hubBarHTML({
    homeHref: '/',
    homeLabel: `field: all ${projectCount} projects`,
    crumbs: page.crumbs,
    links: [{ href: '/', label: `${projectCount} projects`, widePrefix: 'All ', current: page.isHub }],
  });
}

function footer(page: Page): string {
  const link = (href: string, text: string): string =>
    `<a href="${href}"${href === page.path ? ' aria-current="page"' : ''}>${escapeHTML(text)}</a>`;
  const engagements = ENGAGEMENTS.map((e) => link(`/${e.slug}/`, clientName(e.client))).join('');
  return (
    `<footer class="hub-foot fk-on-dark"><div class="wrap hub-foot-in">` +
    `<div class="hub-foot-mark">${fieldLogoSVG({ height: 22, ink: color.hub['on-ink'] })}` +
    `<p class="hub-foot-line">Field deployment portfolio. ${capitalise(countWord(ENGAGEMENTS.length))} fictional clients, ${countWord(projectCount)} projects.</p></div>` +
    `<div class="hub-foot-fine">${plateHTML()}` +
    `<p>Every client on these pages is fictional. Their marks, names and palettes were drawn for this portfolio.</p></div>` +
    `<nav class="hub-foot-nav" aria-label="Portfolio footer">${link('/', `All ${projectCount} projects`)}${engagements}</nav>` +
    `</div></footer>`
  );
}

export function renderPage(page: Page, assets: Assets): string {
  const preload = assets.preload
    .map((href) => `<link rel="preload" href="${escapeHTML(href)}" as="font" type="font/woff2" crossorigin>`)
    .join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHTML(page.title)}</title>
<meta name="description" content="${escapeHTML(page.description)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
${preload}
<style>
${assets.css}
</style>
</head>
<body>
<a class="fk-skip" href="#main">Skip to content</a>
${hubBar(page)}
<main id="main">
${page.main}
</main>
${footer(page)}
</body>
</html>
`;
}
