// What the hub lists: five fictional clients, their engagements and twelve projects (amendment 1, sections 1 and 6;
// routes from ADR 006). Every number a page prints is counted from these lists, never typed into the copy.
import { CLIENT_NAMES, type ClientKey } from './vendor/field-kit-design/src/index.ts';

export type Slug = 'support' | 'claims' | 'plant' | 'bank' | 'scoping';

export interface Engagement {
  client: ClientKey;
  slug: Slug;
  /** What the engagement covers, in a few words, for the eyebrow. */
  area: string;
  /** One sentence about the client, from its brand board where it has one. */
  about: string;
  /** One or two sentences about the engagement. */
  scope: string;
}

export interface Project {
  no: number;
  title: string;
  client: ClientKey;
  /** Working repository name (amendment 1, section 3). */
  repo: string;
  /** `demo`: a working demo this hub links to. `planned`: not built yet; a plain row with no link. */
  status: 'demo' | 'planned';
  /** The row's second line: what the demo does, or what is planned. */
  plan: string;
}

export const ENGAGEMENTS: readonly Engagement[] = [
  {
    client: 'a',
    slug: 'support',
    area: 'support desk',
    about: 'An industrial parts distributor selling bearings, belts, chain, hose and fasteners.',
    scope: 'This engagement covers its support desk, where credits and returns are drafted and approved.',
  },
  {
    client: 'b',
    slug: 'claims',
    area: 'claims intake',
    about: 'A regional mutual insurer. Its mark is a storm glass.',
    scope: 'This engagement covers claims intake.',
  },
  {
    client: 'c',
    slug: 'plant',
    area: 'plant and back office',
    about: 'A foundry and machine shop.',
    scope: 'This engagement covers the plant and its back office.',
  },
  {
    client: 'd',
    slug: 'bank',
    area: 'no public cloud',
    about: 'A credit union named for a flight of five canal locks.',
    scope: 'This engagement works under one rule: no public cloud.',
  },
  {
    client: 'e',
    slug: 'scoping',
    area: 'scoping desk',
    about: 'The scoping desk uses a ruling-pen mark.',
    scope:
      "Its one project turns each client's intake request into a scoped architecture and statement of work. Its test set is the other four engagements, so it comes last in the build order.",
  },
];

/** The portfolio's order: one project at a time, in this order. */
export const BUILD_ORDER: readonly number[] = [7, 10, 12, 9, 6, 3, 8, 5, 4, 1, 2, 11];

export const PROJECTS: readonly Project[] = [
  { no: 1, title: 'Agent delegation broker', client: 'd', repo: 'agent-delegation-broker', status: 'planned', plan: 'Planned: demo with synthetic identities.' },
  { no: 2, title: 'Air-gapped stack deployer', client: 'd', repo: 'airgap-stack-deployer', status: 'planned', plan: 'Planned: demo from CI run replays.' },
  { no: 3, title: 'Legacy ingestor', client: 'b', repo: 'legacy-ingestor', status: 'planned', plan: 'Planned: ingestion runs you can browse.' },
  { no: 4, title: 'Permissioned retrieval', client: 'c', repo: 'permissioned-retrieval', status: 'planned', plan: 'Planned: demo over a synthetic corpus.' },
  { no: 5, title: 'MCP-to-ERP bridge', client: 'c', repo: 'mcp-erp-bridge', status: 'planned', plan: 'Planned: demo against a sandbox ERP.' },
  { no: 6, title: 'PII masking proxy', client: 'b', repo: 'pii-masking-proxy', status: 'planned', plan: 'Planned: demo with synthetic presets.' },
  { no: 7, title: 'Durable approval gate', client: 'a', repo: 'durable-approval-gate', status: 'demo', plan: 'Demo · approve, stop and restart' },
  { no: 8, title: 'Local triage node', client: 'b', repo: 'local-triage-node', status: 'planned', plan: 'Planned: demo from triage run replays.' },
  { no: 9, title: 'AI FinOps dashboard', client: 'a', repo: 'ai-finops-dashboard', status: 'planned', plan: 'Planned: dashboard over example logs.' },
  { no: 10, title: 'Shadow replay harness', client: 'a', repo: 'shadow-replay-harness', status: 'planned', plan: 'Planned: demo from replays.' },
  { no: 11, title: 'Architecture scoper', client: 'e', repo: 'architecture-scoper', status: 'planned', plan: 'Planned: example runs with an interactive compiler.' },
  { no: 12, title: 'Client admin portal', client: 'a', repo: 'client-admin-portal', status: 'planned', plan: "Planned: admin portal using project 07's API." },
];

export const engagementOf = (client: ClientKey): Engagement => {
  const e = ENGAGEMENTS.find((x) => x.client === client);
  if (!e) throw new Error(`no engagement for client ${client}`);
  return e;
};

/** A project's page, under its engagement (ADR 006): `/<engagement>/<repo>/`. Only demos are linked. */
export const projectPath = (p: Project): string => `/${engagementOf(p.client).slug}/${p.repo}/`;

/** The engagement's projects in build order. */
export const projectsOf = (client: ClientKey): Project[] =>
  BUILD_ORDER.map((no) => PROJECTS.find((p) => p.no === no)).filter((p): p is Project => p?.client === client);

export const clientName = (client: ClientKey): string => CLIENT_NAMES[client].name;

export const pad = (n: number): string => String(n).padStart(2, '0');

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** A count as a word, as the copy writes it ("eleven", "five"). */
export function countWord(n: number): string {
  const w = WORDS[n];
  if (w === undefined) throw new Error(`no word for ${n}`);
  return w;
}

export const capitalise = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
