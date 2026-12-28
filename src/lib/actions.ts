import { z } from "zod";
import {
  check,
  access,
  delegate,
  audit,
  live,
  undoApprovals,
  preview,
} from "./db";
import {
  canApprove,
  canEdit,
  admin,
  owner,
  roles,
  same,
  review,
  draft,
  today,
  assess,
  scanStatus,
  sponsorStatus,
  stages,
  jobLabel,
  type State,
  type Job,
  type Member,
  type Docs,
  type Profile,
} from "./model";
const str = z.string().trim().max(3000),
  text = z.string().trim().min(1).max(250),
  url = z.url({ protocol: /^https$/ }).max(1400),
  date = z.iso.date(),
  optional = url.or(z.literal(""));
export const vacancy = z.object({
  title: text,
  company: text,
  description: z.string().trim().min(15).max(30000),
  location: text,
  url,
  salary: str,
  deadline: date.or(z.literal("")),
  posted: date.or(z.literal("")),
});
const long = z.string().max(18000);
const docs = z.object({
  resume: long,
  letter: long,
  criteria: long,
  portfolio: long,
  answers: long,
  to: z.email().or(z.literal("")),
  email: str,
  includeCriteria: z.boolean(),
  includePortfolio: z.boolean(),
});
export const settings = z.object({
  phone: str,
  linkedin: optional,
  availability: str,
  relocation: str,
  salary: str,
  rights: str,
  expiry: date.or(z.literal("")),
  verified: z.boolean(),
  ai: z.boolean(),
  notes: str,
  portfolio: optional,
});
export const command = z.object({
  op: text,
  id: str.default(""),
  email: z.email().toLowerCase().optional(),
  value: z.unknown().optional(),
  rev: z.number().optional(),
  practice: z.boolean().default(false),
});
export type Cmd = z.infer<typeof command>;
export const deployer = (m: Member) =>
  m.active && (m.email === admin || !!m.ship);
export function save(j: Job, d: Docs) {
  j.history.unshift({ date: new Date().toISOString(), docs: j.docs });
  j.history = j.history.slice(0, 15);
  j.revision++;
  j.docs = d;
  j.stage = "Draft";
  delete j.approved;
  j.review = "";
}
export function valid(s: State, j: Job, m: Member) {
  check(canApprove(m));
  check(
    s.profile.verified && s.profile.expiry > today() && s.profile.rights,
    "Confirm current work conditions and expiry",
  );
  const assessment = assess(j);
  check(
    assessment.quote === j.quote &&
      assessment.sponsorStatus === sponsorStatus(j),
    "Recheck sponsorship",
  );
  check(!review(j).issues.length, "Resolve quality warnings");
  check(
    !s.jobs.some((x) => x.id !== j.id && x.sent && same(x, j)),
    "Duplicate submission",
  );
}
export function approve(s: State, j: Job, m: Member) {
  check(j.stage === "Draft");
  valid(s, j, m);
  j.stage = "Approved";
  j.approved = { by: m.email, at: Date.now(), revision: j.revision };
}
export function validateSend(s: State, j: Job, m: Member) {
  valid(s, j, m);
  check(
    j.stage === "Approved" &&
      j.approved?.revision === j.revision &&
      j.approved.by === m.email &&
      Date.now() - j.approved.at < 86400000,
    "Renew your approval",
  );
}
export function change(s: State, m: Member, c: Cmd) {
  const { op, email, value, id } = c;
  if (op === "account" && email) {
    const x = z
      .object({ role: z.enum(roles), active: z.boolean(), ship: z.boolean() })
      .parse(value);
    access(s, m, email, x.role, x.active);
    s.members.find((t) => t.email === email)!.ship = x.active && x.ship;
    audit(
      s,
      m.email,
      "Deployment access " + String(x.active && x.ship) + " · " + email,
    );
    return;
  }
  if (op === "delegate" && email) {
    delegate(s, m, email, z.boolean().parse(value));
    return;
  }
  if (op === "suggest") {
    const body = str.parse(value);
    check(body.length > 2, "Describe your idea");
    (s.chat ??= []).push({
      id: crypto.randomUUID(),
      author: m.email,
      text: body,
      at: new Date().toISOString(),
      status: "Suggested",
    });
    return;
  }
  if (["implement", "deploy", "rollback", "cancel"].includes(op)) {
    check(deployer(m) && !c.practice);
    const item = s.chat?.find((x) => x.id === id);
    check(item);
    check(
      !s.chat?.some((x) =>
        [
          "Building",
          "Preparing",
          "Queued",
          "Deploy requested",
          "Rollback requested",
        ].includes(x.status),
      ),
      "Another release is running",
    );
    if (op === "implement") {
      check(
        ["Suggested", "Failed", "Cancelled", "Rolled back"].includes(
          item.status,
        ),
      );
      item.status = "Queued";
      delete item.error;
    }
    if (op === "deploy") {
      check(item.status === "Review" && value === item.patch);
      item.status = "Deploy requested";
    }
    if (op === "rollback") {
      check(item.status === "Live");
      item.status = "Rollback requested";
    }
    if (op === "cancel") {
      check(item.status === "Review");
      item.status = "Cancelled";
    }
    item.by = m.email;
    audit(s, m.email, op + " · " + id);
    return;
  }
  check(canEdit(m));
  if (op === "scan") {
    check(!c.practice);
    if (scanStatus(s) !== "Idle") return;
    s.scanRequested = true;
    return;
  }
  if (op === "profile") {
    const p = settings.parse(value);
    if (m.email !== owner) {
      check(
        ["rights", "expiry", "verified", "ai"].every(
          (k) => s.profile[k as keyof Profile] === p[k as keyof Profile],
        ),
      );
    }
    if (p.verified)
      check(
        p.rights && p.expiry > today(),
        "Enter work conditions and a future expiry",
      );
    s.profile = p;
    undoApprovals(s);
    audit(s, m.email, "Updated profile");
    return;
  }
  if (op === "watch") {
    const w = z.object({ name: text, url: optional }).parse(value);
    s.watch = [w, ...s.watch.filter((x) => x.name !== w.name)];
    return;
  }
  if (op === "unwatch") {
    s.watch = s.watch.filter((x) => x.name !== id);
    return;
  }
  if (op === "event") {
    const e = z
      .object({
        title: text,
        url,
        date,
        time: str,
        place: text,
        info: str,
        cost: str,
        km: z.number().nonnegative().optional(),
      })
      .parse(value);
    check(e.date >= today(), "Event is in the past");
    s.events = [e, ...s.events.filter((x) => x.url !== e.url)];
    return;
  }
  if (op === "rsvp" || op === "attend") {
    const e = s.events.find((e) => e.url === id);
    check(e);
    if (op === "rsvp") e.saved = !e.saved;
    else e.attended = !e.attended;
    return;
  }
  if (op === "contact") {
    const t = z
      .object({
        name: text,
        company: text,
        stage: text,
        notes: str,
        next: date.or(z.literal("")),
      })
      .parse(value);
    s.contacts = [
      t,
      ...s.contacts.filter((x) => x.name !== t.name || x.company !== t.company),
    ];
    return;
  }
  if (op === "import") {
    const v = vacancy.parse(value);
    check(!s.jobs.some((x) => same(v, x)), "Already in your workspace");
    try {
      s.jobs.unshift(draft(v, s.profile));
    } catch (e) {
      check(false, (e as Error).message);
    }
    audit(s, m.email, "Imported " + v.title);
    return;
  }
  const j = s.jobs.find((j) => j.id === id);
  check(
    j && j.revision === c.rev,
    "Application changed. Reload before continuing.",
  );
  if (op === "star") {
    j.saved = !j.saved;
    return;
  }
  if (op === "notes") {
    Object.assign(
      j,
      z
        .object({ notes: str, referral: z.boolean(), followed: z.boolean() })
        .parse(value),
    );
    return;
  }
  if (op === "stage") {
    const stage = z.enum(stages).parse(value);
    check(
      j.sent &&
        [
          "Submitted",
          "Screening",
          "Interview",
          "Offer",
          "Rejected",
          "Withdrawn",
        ].includes(stage) &&
        j.stage !== "Sending",
    );
    j.stage = stage;
    if (["Interview", "Offer"].includes(stage)) j.interview ??= today();
    if (!["Submitted", "Withdrawn"].includes(stage)) j.response ??= today();
  } else if (op === "confirm") {
    if (j.stage === "Check receipt" || j.stage === "Accepted")
      check(canApprove(m));
    else validateSend(s, j, m);
    check(value === true);
    j.sent ??= today();
    j.stage = "Submitted";
  } else {
    check(["Draft", "Approved", "Dismissed"].includes(j.stage));
    if (op === "save") {
      save(j, docs.parse(value));
    } else if (op === "regenerate") {
      save(j, draft(j, s.profile).docs);
    } else if (op === "dismiss" || op === "restore") {
      delete j.approved;
      j.stage = op === "dismiss" ? "Dismissed" : "Draft";
      j.revision++;
    } else if (op === "approve") {
      check(value === true);
      approve(s, j, m);
    } else check(false);
  }
  audit(s, m.email, op + " · " + jobLabel(j) + " v" + j.revision);
}
