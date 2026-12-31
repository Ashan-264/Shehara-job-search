export const roles = ["Viewer", "Editor", "Approver"] as const;
export type Member = {
  email: string;
  role: (typeof roles)[number];
  active: boolean;
  delegated: boolean;
  ship?: boolean;
  subject?: string;
  epoch: number;
};
export const today = (d = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Australia/Melbourne" }).format(
    d,
  );
export const later = (days: number, base = today()) => {
  let d = new Date(base + "T12:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
export function workDays(since: string) {
  let days = 0;
  for (let d = since; d < today() && days < 40;) {
    d = later(1, d);
    if (![0, 6].includes(new Date(d).getUTCDay())) days++;
  }
  return days;
}
export const profile = {
  phone: "",
  linkedin: "",
  availability: "",
  relocation: "",
  salary: "",
  rights: "",
  expiry: "",
  verified: false,
  ai: false,
  notes: "",
  portfolio: "",
};
export type Profile = typeof profile;
export const tracks = ["Statutory", "Strategic", "Consultancy"];
export const stages = [
  "Draft",
  "Approved",
  "Sending",
  "Check receipt",
  "Accepted",
  "Submitted",
  "Screening",
  "Interview",
  "Offer",
  "Rejected",
  "Withdrawn",
  "Dismissed",
] as const;
export type Stage = (typeof stages)[number];
export type Vacancy = {
  title: string;
  company: string;
  location: string;
  url: string;
  description: string;
  deadline: string;
  salary: string;
  posted: string;
};
export type Docs = {
  letter: string;
  resume: string;
  criteria: string;
  portfolio: string;
  answers: string;
  email: string;
  to: string;
  includeCriteria: boolean;
  includePortfolio: boolean;
};
export type Job = Vacancy & {
  id: string;
  found: string;
  quote: string;
  sponsorStatus?: "offered" | "unconfirmed" | "unavailable";
  score: number;
  track: string;
  matched: string[];
  gaps: string[];
  requirements: string[];
  stage: Stage;
  docs: Docs;
  research: string;
  source: string;
  review: string;
  revision: number;
  history: { date: string; docs: Docs }[];
  approved?: { by: string; at: number; revision: number };
  sent?: string;
  interview?: string;
  response?: string;
  notes: string;
  referral: boolean;
  saved: boolean;
  generated?: boolean;
  followed?: boolean;
};
export type EventItem = {
  title: string;
  url: string;
  date: string;
  time: string;
  place: string;
  info: string;
  saved?: boolean;
  attended?: boolean;
  cost?: string;
  km?: number;
};
export type Contact = {
  name: string;
  company: string;
  stage: string;
  notes: string;
  next: string;
};
export type Suggestion = {
  id: string;
  author: string;
  text: string;
  at: string;
  status: string;
  patch?: string;
  previous?: string;
  error?: string;
  by?: string;
  base?: string;
};
export type Release = {
  id: string;
  idea: string;
  by: string;
  at: string;
  config: string;
  restoredFrom?: string;
  commit?: string;
  run?: string;
  status: "Queued" | "Testing" | "Deploying" | "Live" | "Previous" | "Failed";
};
export type State = {
  releases?: Release[];
  chat?: Suggestion[];
  runner?: number;
  members: Member[];
  profile: Profile;
  jobs: Job[];
  events: EventItem[];
  contacts: Contact[];
  watch: { name: string; url: string }[];
  audit: string[];
  runs: string[];
  lastScan: string;
  scanStats?: Record<string, number>;
  discovery?: {
    start: string;
    end: string;
    day?: string;
    lastMorning?: string;
    claimedAt?: number;
    used: number;
    dayUsed: number;
  };
  jobSearches?: number[];
  scanRequested: boolean;
  scanStarted?: number;
  token?: string;
  nylas?: {
    grantId: string;
    clientId: string;
    region: string;
    revoking?: boolean;
  };
  created: number;
  rev: number;
  usage: { date: string; search: number; ai: number };
  heartbeat?: number;
  searchProviders?: { serp: boolean; brave: boolean };
};
export const canEdit = (m: Member) => m.active && m.role !== "Viewer";
export const dailyTarget = 20;
// Filter listings before ranking. Saved roles and application history use their own views.
export function matchesJobTitle(title: string, excluded: string[] = []) {
  const words = title.toLowerCase().split(/[^\p{L}\p{N}]+/u);
  return !excluded.some((term) => words.includes(term.toLowerCase()));
}
// Older records were only accepted with a positive sponsorship quote.
export function sponsorStatus(j: Pick<Job, "quote" | "sponsorStatus">) {
  return j.sponsorStatus ?? (j.quote ? "offered" : "unconfirmed");
}
export const sponsorLabels = {
  offered: "Sponsorship offered or considered",
  unconfirmed: "Sponsorship unconfirmed",
  unavailable: "No sponsorship offered",
};
export function rankJobs(a: Job, b: Job) {
  const ranks = { offered: 0, unconfirmed: 1, unavailable: 2 };
  const seniority = (j: Job) =>
    /\b(senior|principal|manager|lead|director)\b/i.test(j.title)
      ? 2
      : /\b(graduate|junior|assistant|cadet|entry.level)\b/i.test(j.title)
        ? 0
        : 1;
  return (
    ranks[sponsorStatus(a)] - ranks[sponsorStatus(b)] ||
    seniority(a) - seniority(b) ||
    b.score - a.score ||
    b.found.localeCompare(a.found)
  );
}
export function dailyPicks(jobs: Job[], day = today()) {
  const open = jobs.filter(
    (j) =>
      !j.sent &&
      j.stage !== "Dismissed" &&
      !/\b(?:EOI|expressions? of interest)\b/i.test(j.title) &&
      (j.deadline
        ? j.deadline >= day
        : (j.posted || j.found) >= later(-30, day)),
  );
  const fresh = open.filter((j) => j.found === day).sort(rankJobs);
  const earlier = open.filter((j) => j.found < day).sort(rankJobs);
  return {
    fresh,
    picks: [...fresh, ...earlier].slice(0, dailyTarget).sort(rankJobs),
  };
}
export function scanStatus(
  s: Pick<State, "scanStarted" | "scanRequested" | "discovery">,
  now = Date.now(),
) {
  if (
    [s.scanStarted, s.discovery?.claimedAt].some(
      (start) => start && now - start < 1_600_000,
    )
  )
    return "Running";
  return s.scanRequested ? "Queued" : "Idle";
}
export type Bio = {
  candidate: string;
  admin: string;
  owner: string;
  home: string;
  degree: string;
  projects: { name: string; date: string; text: string }[];
};
export type ClientState = Omit<State, "token" | "nylas" | "jobSearches"> & {
  bio: Bio;
  me: Member;
  preview: boolean;
  mail: boolean;
  mailProvider: "Nylas" | "Microsoft" | null;
  revoking: boolean;
  nylasReady: boolean;
  microsoftReady: boolean;
  live: boolean;
  hosted: boolean;
  productionReleases?: boolean;
  shared: boolean;
  brave: boolean;
  serp: boolean;
  cloud: boolean;
  practice: boolean;
};
export const jobLabel = (j: Vacancy) => j.title + " · " + j.company;
export function evidence(line: string, track: string) {
  if (/GIS|walk|mapping|site|scheme|statutory|controls/i.test(line)) return 0;
  if (/architect|drawing|design|CAD/i.test(line)) return 3;
  if (/research|policy|affordable/i.test(line)) return 1;
  if (/strateg|report|present|communication/i.test(line)) return 2;
  return -1;
}
export function checkDraft(j: Job, { owner, candidate, projects }: Bio) {
  const d = j.docs;
  const all = [
    d.resume,
    d.letter,
    d.email,
    d.includeCriteria ? d.criteria : "",
    d.includePortfolio ? d.portfolio : "",
  ].join("\n");
  const issues: string[] = [];
  if (!d.letter.includes(j.company) || !d.letter.includes(j.title))
    issues.push("Name the role and employer in the letter");
  if (!d.letter.includes(candidate) || !d.resume.includes(owner))
    issues.push("Check signature and contact details");
  if (d.letter.split(/\s+/).length < 150 || d.letter.split(/\s+/).length > 410)
    issues.push("Check letter length");
  if (/\[.+?\]/.test(all)) issues.push("Resolve placeholders");
  if (
    (d.includeCriteria && !d.criteria.trim()) ||
    (!d.includeCriteria &&
      /address.{0,25}criteria|respond.{0,20}criteria/i.test(j.description))
  )
    issues.push("Include selection criteria");
  if (
    !projects.some(
      (x) =>
        d.letter.includes(x.text.slice(0, 20)) ||
        (x.name.split(" ").slice(0, 2).join(" ").length > 6 &&
          d.letter
            .toLowerCase()
            .includes(x.name.toLowerCase().split(" ").slice(0, 2).join(" "))),
    )
  )
    issues.push("Include a specific example");
  if (
    /PIA.accredited|permanent resident|Australian citizen|chartered planner|master.s? degree|\b\d+\+? years.{0,16}experience|worked (?:at|for) (?:the )?City (?:Council|of [A-Z]+)/i.test(
      all,
    )
  )
    issues.push("Unverified qualification, work rights or experience");
  if (d.includePortfolio && !d.portfolio.trim())
    issues.push("Missing portfolio");
  return {
    issues,
    score: Math.max(
      0,
      100 - issues.length * 15 - (j.research ? 0 : 8) - (j.gaps.length ? 5 : 0),
    ),
  };
}
export const attachments = (d: Docs) =>
  [
    "resume",
    "letter",
    ...(d.includeCriteria ? ["criteria"] : []),
    ...(d.includePortfolio ? ["portfolio"] : []),
  ] as const;
export function coach(j: Job) {
  return [
    "Why " + j.company + "?",
    "Which local planning controls apply in " + j.location + "?",
    "How would you investigate a proposal with conflicting community feedback?",
    ...j.requirements
      .slice(0, 3)
      .map((s) => "What evidence can you give for this criterion? " + s),
    "How would you explain your current work rights and future sponsorship needs?",
    "Ask the panel which project a graduate would contribute to first.",
  ];
}
export function followup(j: Job, candidate: string) {
  return (
    "Dear " +
    j.company +
    " hiring team,\n\nI applied for the " +
    j.title +
    " position on " +
    j.sent +
    ". I remain very interested in the opportunity and would be happy to share further work samples. Is there an update on the recruitment timeline?\n\nKind regards,\n" +
    candidate
  );
}
