import { candidateProfile } from "./hosted-profile";
const { owner, candidate, projects, resume, degree, home, admin, reviewer } =
  candidateProfile();
export { owner, candidate, projects, resume, degree, home, admin, reviewer };
export * from "./shared";
import {
  today,
  later,
  profile,
  tracks,
  evidence,
  checkDraft,
  type Member,
  type Profile,
  type State,
  type Job,
  type Vacancy,
} from "./shared";
export const bio = { candidate, admin, owner, home, degree, projects };
export const review = (j: Job) => checkDraft(j, bio);
export function fresh(): State {
  return {
    members: [admin, owner, reviewer].map((email) => ({
      email,
      role: email === admin ? "Editor" : "Approver",
      active: true,
      delegated: false,
      epoch: 0,
    })),
    profile: { ...profile },
    jobs: [],
    events: [],
    contacts: [],
    watch: [
      "Urbis",
      "Ethos Urban",
      "Hansen Partnership",
      "Tract",
      "GHD",
      "WSP",
      "AECOM",
    ].map((name) => ({ name, url: "" })),
    audit: [],
    runs: [],
    lastScan: "",
    scanRequested: false,
    created: Date.now(),
    rev: 0,
    usage: { date: today(), search: 0, ai: 0 },
  };
}
export function canApprove(m: Member) {
  return (
    m.active && (m.email === owner || (m.role === "Approver" && m.delegated))
  );
}
export function relevant(title: string) {
  return (
    /\b((town|urban|regional|strategic|statutory|land use|development assessment|city|graduate|assistant|junior|municipal|development|housing|contributions) (and regional )?planner|planning (officer|consultant|assistant|graduate)|town planning|urban planning|statutory planning (reform|lead|manager)|manager (?:strategic (?:&|and) statutory )?planning|development contributions assistant|planner\s*[-–(]\s*(statutory|strategic|town))\b/i.test(
      title,
    ) &&
    !/\b(financial|workforce|production|maintenance|construction|supply|demand|project|transport|transportation|mine|media|inventory|financial|environmental|social|event|asset) (planning|planner)\b/i.test(
      title,
    )
  );
}
export function sponsorship(text: string) {
  const lines = text
    .split(/(?<=[.!?])\s+|[\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const topic = /\b(sponsor(?:ship|ing|ed)?|482|subclass 494)\b/i;
  const conflict = lines.some(
    (s) =>
      /(?:citizens?(?:hip)? (?:or|and) permanent residents? only|must (?:be|have) (?:an? )?(?:australian citizen|permanent residen|permanent (?:Australian )?work rights)|(?:only|require[sd]?) (?:Australian )?citizens?\b)/i.test(
        s,
      ) ||
      (topic.test(s) &&
        /\b(no|not|cannot|can't|unable|without|won’t|won't|unavailable|ineligible|never|exclude[ds]?|except|unfortunately|don't|neither|unlikely|other roles|elsewhere|isn't|isn’t|cannot)\b/i.test(
          s,
        )),
  );
  if (
    conflict ||
    /no (?:visa )?sponsorship|citizens? (?:and|or) (?:PR|permanent residents?) only|sponsorship.{0,24}(?:not |un)available/i.test(
      text,
    )
  )
    return "";
  return (
    lines.find(
      (s) =>
        s.length <= 550 &&
        topic.test(s) &&
        !/(sports?|community|event|conference|charity|seeking|past roles|historical|previously|in the past|other positions|\?)/i.test(
          s,
        ) &&
        /(?:visa|482|494|employment|work|employer)[ -]+sponsorship (?:is |may be |can be |will be )?(?:available|considered|offered|provided|possible)|(?:^|\bwe )(?:can |will |may |are (?:open|willing) to )?(?:offer|provide|consider) (?:[a-z0-9-]+ ){0,4}sponsorship|^(?:sponsorship|482) (?:is |may be |can be |will be )?(?:available|considered|offered|provided)|\b(?:can|will|may|willing to) sponsor (?:a |the |suitable |eligible |successful |qualified |right |international )*(?:applicants?|candidates?|visa|you)|employer.sponsored visa pathway (?:is )?(?:available|offered)/i.test(
          s,
        ),
    ) || ""
  );
}
export function same(a: Vacancy, b: Vacancy) {
  const normal = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const role = (s: string) =>
    normal(
      s
        .replace(/\s*[-–]\s*copy$/i, "")
        .replace(/\bexpressions? of interest\b/i, "EOI")
        .replace(/&(?:amp;)?/gi, "and"),
    );
  const sameEmployer = normal(a.company) === normal(b.company);
  const sameRole = role(a.title) === role(b.title);
  // Regional boards often omit the suburb or use a different feed expiry.
  const council = /\b(council|shire|city of|municipality)\b/i.test(a.company);
  const overlap =
    !a.posted ||
    !b.posted ||
    (a.posted <= (b.deadline || "9999") && b.posted <= (a.deadline || "9999"));
  const canon = (u: string) => {
    const x = new URL(u);
    for (const k of [...x.searchParams.keys()])
      if (/^(utm_|ref$|source$)/i.test(k)) x.searchParams.delete(k);
    return x.host + x.pathname.replace(/\/$/, "") + x.search;
  };
  return (
    canon(a.url) === canon(b.url) ||
    (sameEmployer && sameRole && council && overlap) ||
    (sameEmployer &&
      sameRole &&
      normal(a.location) === normal(b.location) &&
      (!a.deadline || !b.deadline || a.deadline === b.deadline))
  );
}
export function assess(v: Vacancy) {
  if (
    !relevant(v.title) ||
    !/town plann(?:ing|er)|planning (?:scheme|assessments?|applications?)|urban (?:and regional )?plann(?:ing|er)|statutory planning|land.use|development applications?|development assessment|planning permits?|urban development|local planning|strategic planning|regional planning/i.test(
      v.description + " " + v.title,
    )
  )
    throw Error("Outside town planning");
  if (
    !/\b(Australia|Victoria|VIC|Queensland|QLD|New South Wales|NSW|Tasmania|TAS|SA|WA|ACT|NT|Northern Territory|Melbourne|Sydney|Brisbane|Adelaide|Perth|Canberra|Darwin|Hobart)\b/i.test(
      v.location,
    )
  )
    throw Error("Confirm the Australian location and state");
  if (
    /\b(?:United States|USA|United Kingdom|Canada|New Zealand|South Africa)\b/i.test(
      v.location,
    )
  )
    throw Error("Confirm the Australian location and state");
  const unavailable =
    /\bno (?:visa |work |employer )?sponsorship\b|\b(?:cannot|can't|unable to|do not|does not|won't|will not|not able to|not eligible for)\s+(?:offer |provide |consider )?(?:\w+ ){0,3}sponsor(?:ship)?\b|\bsponsorship\b[^.!?\n]{0,38}\b(?:not available|unavailable|not (?:be )?(?:offered|provided|considered|possible|supported))\b/i.test(
      v.description,
    );
  const quote = unavailable ? "" : sponsorship(v.description);
  const sponsorStatus: NonNullable<Job["sponsorStatus"]> = quote
    ? "offered"
    : unavailable
      ? "unavailable"
      : "unconfirmed";
  if (v.deadline && v.deadline < today())
    throw Error("Applications have closed");
  const text = v.title + " " + v.description;
  const track = /strategic|housing|policy|structure plan/i.test(v.title)
    ? tracks[1]
    : /consult|private practice/i.test(text)
      ? tracks[2]
      : tracks[0];
  const terms: [RegExp, string][] = [
    [/GIS|spatial|mapping/i, "GIS mapping"],
    [/scheme|statutory|legislat|controls|permit/i, "Planning controls"],
    [/policy|housing|research/i, "Policy research"],
    [/report|writing|written/i, "Report writing"],
    [/community|engagement|customer/i, "Community engagement"],
    [/drawing|design|AutoCAD/i, "Technical design"],
    [/analysis|analytical/i, "Site analysis"],
    [/strategy|strategic/i, "Strategy development"],
  ];
  const matched = terms.filter(([r]) => r.test(text)).map(([, s]) => s);
  const gaps = [
    [
      /\b([2-9]|\d\d|two|three|four|five)\+?\s*(?:years?|yrs)|senior|principal|manager|lead\b/i,
      "Experience or seniority above graduate level",
    ],
    [
      /accredit|PIA membership|registered planner/i,
      "Check degree accreditation or membership",
    ],
    [/master.s? degree|postgraduate/i, "Check postgraduate requirement"],
    [/licen[cs]e/i, "Confirm licence"],
    [/unrestricted|full work|full working/i, "Check work rights and duration"],
    [
      /\b(NSW|Queensland|WA|SA|QLD|Tasmania|Western Australia)\b/i,
      "Verify local planning framework",
    ],
  ]
    .filter(([r]) => (r as RegExp).test(text + " " + v.location))
    .map(([, s]) => String(s));
  const requirements = v.description
    .split(/\n|(?<=[.?!])\s+/)
    .map((s) => s.trim())
    .filter(
      (s) =>
        s.length > 12 &&
        !/sponsor/i.test(s) &&
        /essential|must|experience|knowledge|ability|skills?|degree|demonstrat|proficien|qualification|capability|criteria|required/i.test(
          s,
        ),
    )
    .slice(0, 12);
  const score = Math.min(
    100,
    48 +
      Math.min(30, matched.length * 6) +
      (/graduate|junior|entry.level|assistant/i.test(text) ? 17 : 6) +
      (v.posted && v.posted >= later(-2) ? 5 : 0) -
      gaps.length * 9,
  );
  return {
    quote,
    sponsorStatus,
    track,
    matched,
    gaps,
    requirements,
    score: Math.max(0, score),
  };
}
export function draft(v: Vacancy, p: Profile): Job {
  const a = assess(v),
    { track, requirements, matched } = a;
  const pair =
    track === tracks[0] ? [0, 3] : track === tracks[1] ? [1, 2] : [3, 0];
  const [x, y] = pair.map((i) => projects[i]);
  const letter = [
    "Dear " + v.company + " hiring team,",
    "I am applying for the " +
      v.title +
      " position in " +
      v.location +
      ". I recently completed my " +
      degree.split(",")[0] +
      " and would like to bring my planning research and practical design experience to your team. " +
      (matched.length
        ? "Your focus on " +
          matched.slice(0, 2).join(" and ").toLowerCase() +
          " connects directly with work I have done during my studies and architectural placement."
        : "I would welcome the opportunity to contribute to your planning team."),
    (pair[0] === 3 ? "" : "For my university project on " + x.name + ", ") +
      (pair[0] === 3 ? x.text : x.text),
    (pair[1] === 3
      ? ""
      : "In a separate university project on " + y.name + ", ") + y.text,
    [
      "I would bring that same attention to planning controls and site context when reviewing proposals and explaining recommendations to applicants.",
      "I would bring a habit of testing assumptions against local evidence and explaining the trade-offs between policy options.",
      "I would draw on both spatial analysis and design documentation to help communicate planning advice clearly to clients.",
    ][tracks.indexOf(track)],
    "I would welcome a conversation about the work ahead for " +
      v.company +
      " and how I could contribute. Thank you for considering my application.",
    "Kind regards,\n" + candidate,
  ].join("\n\n");
  const docs = {
    letter,
    resume: resume(track, p).replace(
      "PROFILE\n",
      "PROFILE\nTarget role · " + v.title + " at " + v.company + "\n",
    ),
    criteria: requirements
      .map((s) => {
        const i = evidence(s, track);
        return (
          s +
          "\n" +
          (i >= 0
            ? projects[i].date + " · " + projects[i].text
            : /degree|qualification/i.test(s)
              ? degree
              : "[Confirm supporting evidence]")
        );
      })
      .join("\n\n"),
    portfolio:
      [x, y].map((o) => o.name + "\n" + o.date + "\n" + o.text).join("\n\n") +
      (p.portfolio ? "\n\n" + p.portfolio : ""),
    answers: [
      "Current work rights: " + (p.verified ? p.rights : "[Confirm via VEVO]"),
      "Future sponsorship required: Yes",
      "Availability: " + (p.availability || "[Confirm]"),
      "Relocation: " + (p.relocation || "[Confirm]"),
      "Salary: " + (p.salary || "[Confirm]"),
    ].join("\n"),
    email:
      "Dear " +
      v.company +
      " hiring team,\n\nPlease find attached my application for the " +
      v.title +
      " position. Thank you for your consideration.\n\nKind regards,\n" +
      candidate,
    to: "",
    includeCriteria: /address.{0,25}criteria|respond.{0,20}criteria/i.test(
      v.description,
    ),
    includePortfolio: false,
  };
  return {
    ...v,
    ...a,
    id: crypto.randomUUID(),
    found: today(),
    docs,
    stage: "Draft",
    research: "",
    source: "",
    review: "",
    revision: 1,
    history: [],
    notes: "",
    referral: false,
    saved: false,
  };
}
