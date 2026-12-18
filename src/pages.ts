// The six static entry points field-site owns (ADR 006): the hub at / and one landing page per engagement.
// The design's projects screen is the model, and its copy is kept where it still holds.
import { clientLogoSVG, clientMarkSVG, color, escapeHTML } from './vendor/field-kit-design/src/index.ts';
import {
  BUILD_ORDER,
  ENGAGEMENTS,
  PROJECTS,
  capitalise,
  clientName,
  countWord,
  pad,
  projectPath,
  projectsOf,
  type Engagement,
  type Project,
} from './data.ts';
import type { Page } from './layout.ts';

const demos = PROJECTS.filter((p) => p.status === 'demo');
const planned = PROJECTS.filter((p) => p.status === 'planned');
const [demo] = demos;
// The copy below describes project 07's demo; if the demos change, the copy has to change with them.
if (demos.length !== 1 || !demo || demo.no !== 7) throw new Error('the hub copy describes exactly one demo, project 07');
const DEMO_HREF = projectPath(demo);
const DESCRIPTION_PREFIX = 'Demo · fictional client.';

/** A project row. Only a demo is a link; a planned project is plain text with no hover state. */
function row(p: Project): string {
  const no = `<span class="prow-no">${pad(p.no)}</span><span class="prow-title">${escapeHTML(p.title)}</span>`;
  if (p.status === 'demo') {
    return (
      `<li class="prow prow-open"><a class="prow-in" href="${escapeHTML(projectPath(p))}">${no}` +
      `<span class="prow-avail">Open demo</span><span class="prow-plan">Approve a credit, stop its worker and restart it.</span></a></li>`
    );
  }
  return `<li class="prow"><span class="prow-in">${no}<span class="prow-avail">${escapeHTML(p.plan)}</span></span></li>`;
}

/** The planned build order drawn as a scale, read at the one demo: an illustration, hidden from screen readers. */
function rule(): string {
  const W = 1200;
  const step = W / 13;
  const x = (i: number): number => step * (i + 0.5) + step * 0.25;
  const at = x(BUILD_ORDER.indexOf(demo?.no ?? 7));
  const ticks = Array.from({ length: 61 }, (_, k) => {
    const tx = ((W / 60) * k).toFixed(2);
    return `<line x1="${tx}" y1="${k % 5 === 0 ? 40 : 50}" x2="${tx}" y2="62"/>`;
  }).join('');
  const blocks = BUILD_ORDER.map((no, k) => {
    const p = PROJECTS.find((q) => q.no === no);
    const opacity = p?.client === 'a' ? 1 : 0.35 + 0.1 * 'abcde'.indexOf(p?.client ?? 'a');
    const bx = x(k);
    return (
      `<rect x="${(bx - step * 0.42).toFixed(2)}" y="68" width="${(step * 0.84).toFixed(2)}" height="8" opacity="${opacity.toFixed(2)}"/>` +
      `<line x1="${bx.toFixed(2)}" y1="62" x2="${bx.toFixed(2)}" y2="88" stroke-width="2"/>`
    );
  }).join('');
  return (
    `<svg class="rule-svg" viewBox="0 0 ${W} 120" preserveAspectRatio="none" aria-hidden="true" focusable="false">` +
    `<line x1="0" y1="62" x2="${W}" y2="62" stroke="${color.hub['on-ink']}" stroke-width="1.5"/>` +
    `<g stroke="${color.hub['on-ink-dim']}" stroke-width="1">${ticks}</g>` +
    `<g fill="${color.hub['on-ink']}" stroke="${color.hub['on-ink']}">${blocks}</g>` +
    `<line x1="${at.toFixed(2)}" y1="14" x2="${at.toFixed(2)}" y2="106" stroke="${color.hub.signal}" stroke-width="4" vector-effect="non-scaling-stroke"/>` +
    `</svg>`
  );
}

function hub(): Page {
  const lead =
    `Open project ${pad(demo?.no ?? 7)} to approve a credit and stop or restart its worker. ` +
    `${capitalise(countWord(planned.length))} other projects are planned across ${countWord(ENGAGEMENTS.length)} fictional clients.`;
  const labels = BUILD_ORDER.map((n) => `<li${n === demo?.no ? ' class="is-on"' : ''}>${pad(n)}</li>`).join('');
  const groups = ENGAGEMENTS.map((e) => {
    const k = e.client;
    return (
      `<section class="pgroup client-${k}" aria-labelledby="pg-${k}">` +
      `<header class="pgroup-head">` +
      `<span class="pgroup-mark">${clientMarkSVG(k, { size: 34 })}</span>` +
      `<h2 id="pg-${k}" class="pgroup-h"><span class="pgroup-k">Client ${k.toUpperCase()}</span>` +
      `<a href="/${e.slug}/">${escapeHTML(clientName(k))}</a></h2>` +
      `<p class="pgroup-area">${escapeHTML(capitalise(e.area))}</p>` +
      `<p class="fict-tag">Fictional client</p>` +
      `</header>` +
      `<ul class="prows">${projectsOf(k).map(row).join('')}</ul>` +
      `</section>`
    );
  }).join('\n');
  return {
    path: '/',
    title: 'Projects · field',
    description: `${DESCRIPTION_PREFIX} ${capitalise(countWord(PROJECTS.length))} projects across ${countWord(ENGAGEMENTS.length)} fictional clients: project ${pad(demo?.no ?? 7)}, a durable approval gate, has a demo, and ${countWord(planned.length)} are planned.`,
    crumbs: ['Field deployment portfolio', 'Projects'],
    isHub: true,
    main:
      `<header class="proj-head fk-on-dark"><div class="wrap">` +
      `<div class="proj-head-in">` +
      `<p class="eyebrow">Field deployment portfolio</p>` +
      `<h1 class="page-h">Projects</h1>` +
      `<p class="page-lead">${lead}</p>` +
      `<a class="proj-cta" href="${escapeHTML(DEMO_HREF)}">Open the approval-gate demo</a>` +
      `</div>` +
      `<div class="rule" aria-hidden="true">${rule()}<ol class="rule-labels">${labels}</ol></div>` +
      `<p class="rule-note">The scale shows the planned build order; project ${pad(demo?.no ?? 7)} comes first.</p>` +
      `</div></header>\n` +
      `<div class="wrap proj-groups">\n${groups}\n</div>`,
  };
}

/** What the engagement's rows add up to, in words. */
export function engagementStatus(projects: readonly Project[]): string {
  const withDemo = projects.filter((p) => p.status === 'demo');
  const rest = projects.length - withDemo.length;
  if (withDemo.length === 0) {
    if (projects.length === 1) return 'Its project is planned; it has no demo yet.';
    if (projects.length === 2) return 'Both projects are planned; neither has a demo yet.';
    return `All ${countWord(projects.length)} projects are planned; none has a demo yet.`;
  }
  const which = withDemo.map((p) => pad(p.no)).join(' and ');
  return `Project ${which} has a demo. The other ${countWord(rest)} ${rest === 1 ? 'is' : 'are'} planned.`;
}

function engagement(e: Engagement): Page {
  const k = e.client;
  const name = clientName(k);
  const projects = projectsOf(k);
  const status = engagementStatus(projects);
  return {
    path: `/${e.slug}/`,
    title: `${name} · Engagement ${k.toUpperCase()} · field`,
    description: `${DESCRIPTION_PREFIX} ${e.about} ${status}`,
    crumbs: ['Field deployment portfolio', `Engagement ${k.toUpperCase()} · ${name}`],
    isHub: false,
    main:
      `<div class="client-${k}">` +
      `<header class="eng-head"><div class="wrap eng-head-in">` +
      `<p class="eyebrow">Engagement ${k.toUpperCase()} · ${escapeHTML(e.area)}</p>` +
      `<h1 class="eng-h"><span class="fk-sr-only">${escapeHTML(name)}</span>${clientLogoSVG(k, { height: 34, tag: true })}</h1>` +
      `<p class="fict-tag">Fictional client</p>` +
      `<p class="eng-lead">${escapeHTML(e.about)} ${escapeHTML(e.scope)}</p>` +
      `</div></header>\n` +
      `<section class="wrap eng-body" aria-labelledby="eng-projects">` +
      `<h2 id="eng-projects" class="eng-sub">Projects</h2>` +
      `<p class="eng-status">${status}</p>` +
      `<ul class="prows">${projects.map(row).join('')}</ul>` +
      `</section>` +
      `</div>`,
  };
}

export function pages(): Page[] {
  return [hub(), ...ENGAGEMENTS.map(engagement)];
}

