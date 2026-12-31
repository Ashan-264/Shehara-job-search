import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { nylasConfig } from "./nylas-config";
import {
  bio,
  fresh,
  draft,
  admin,
  owner,
  canApprove,
  type State,
  type Member,
  type ClientState,
  later,
} from "./model";
const globals = globalThis as typeof globalThis & {
  careerPool?: pg.Pool;
  sharedCareerPool?: pg.Pool;
};
export const sharedWorkspace = () => Boolean(process.env.WORKSPACE_KEY);
function pool(shared: boolean) {
  const name = shared ? "sharedCareerPool" : "careerPool";
  const connectionString = shared
    ? process.env.WORKSPACE_DATABASE_URL ||
      (process.env.VERCEL === "1" ? process.env.DATABASE_URL : undefined)
    : process.env.DATABASE_URL;
  if (!connectionString) throw Error("Missing database configuration");
  return (globals[name] ??= new pg.Pool({
    connectionString,
    max: shared ? 3 : 6,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 15000,
  }));
}
export const origin = () => process.env.APP_ORIGIN || "http://127.0.0.1:3415";
export const preview = () =>
  process.env.LOCAL_PREVIEW === "1" &&
  /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin());
export function check(ok: unknown, message = "Access denied"): asserts ok {
  if (!ok) throw new Problem(message);
}
export class Problem extends Error {}
function key(context: string) {
  const value =
    context === "shared" ? process.env.WORKSPACE_KEY : process.env.APP_KEY;
  if (!value || !/^[\da-f]{64}$/i.test(value))
    throw Error("Missing encryption key");
  return Buffer.from(value, "hex");
}
export function seal(value: unknown, context: string) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", key(context), iv);
  c.setAAD(Buffer.from(context));
  const data = Buffer.concat([c.update(JSON.stringify(value)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString("base64url");
}
export function open<T>(s: string, context: string): T {
  const b = Buffer.from(s, "base64url"),
    c = createDecipheriv("aes-256-gcm", key(context), b.subarray(0, 12));
  c.setAAD(Buffer.from(context));
  c.setAuthTag(b.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([c.update(b.subarray(28)), c.final()]).toString(),
  );
}
export function practiceState() {
  const s = fresh();
  s.jobs = [
    "Graduate Town Planner",
    "Assistant Strategic Planner",
    "Graduate Planning Consultant",
    "Statutory Planner",
  ].map((title, i) => {
    const company = [
      "Banksia Planning",
      "Juniper Council",
      "Hearth Urban",
      "Fern City",
    ][i];
    return draft(
      {
        title,
        company,
        location: [
          "Melbourne, VIC",
          "Geelong, VIC",
          "Brisbane, QLD",
          "Sydney, NSW",
        ][i],
        salary: "",
        description:
          "Town planning graduate opportunity. Demonstrate knowledge of planning controls and GIS mapping. Strong report writing skills. Experience with policy research and community engagement. " +
          (i === 1
            ? "Visa sponsorship considered for suitable applicants."
            : "Visa sponsorship available."),
        deadline: later(i + 3),
        posted: later(-i),
        url: "https://example.org/job/" + i,
      },
      s.profile,
    );
  });
  s.jobs[3].stage = "Interview";
  s.jobs[3].sent = later(-12);
  s.jobs[3].interview = later(-1);
  s.events = [
    {
      title: "Emerging planners breakfast",
      date: later(4),
      time: "8:00 am",
      place: "Melbourne",
      info: "Practice event",
      url: "https://example.org/event",
    },
  ];
  return s;
}
let ready: Promise<unknown> | undefined;
export async function db<T>(
  fn: (s: State) => T | Promise<T>,
  practice = false,
  read = false,
): Promise<T> {
  const shared = !practice && sharedWorkspace();
  const id = shared
    ? "shared"
    : (preview() ? "local" : "main") + (practice ? "-practice" : "");
  const orm = drizzle(pool(shared));
  if (shared && read) {
    // Read the complete encrypted snapshot in one round trip.
    const result = await orm.execute(
      sql`select payload from careers where id=${id}`,
    );
    if (!result.rowCount) throw Error("Shared workspace has not been imported");
    return fn(open<State>(result.rows[0].payload as string, id));
  }
  if (!shared)
    await (ready ??= orm
      .execute(
        sql.raw(
          "CREATE TABLE IF NOT EXISTS careers (id text primary key, payload text not null)",
        ),
      )
      .then((v) => v)
      .catch((e) => {
        ready = undefined;
        throw e;
      }));
  return orm.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(841273)`);
    const res = await tx.execute(
      sql`select payload from careers where id=${id}`,
    );
    if (shared && !res.rowCount)
      throw Error("Shared workspace has not been imported");
    const s: State = res.rowCount
      ? open(res.rows[0].payload as string, id)
      : practice
        ? practiceState()
        : fresh();
    if (practice && preview()) {
      s.profile.verified = true;
      s.profile.expiry = later(180);
      s.profile.rights = "Practice example only";
      const local = s.members.find((m) => m.email === admin)!;
      local.role = "Approver";
      local.delegated = true;
    }
    const result = await fn(s);
    if (!read || !res.rowCount) {
      s.rev++;
      const payload = seal(s, id);
      await tx.execute(
        sql`insert into careers values (${id},${payload}) on conflict (id) do update set payload=excluded.payload`,
      );
    }
    return result;
  });
}
export const identity = (member: Member) => ({
  email: member.email,
  epoch: member.epoch,
  expires: Date.now() + 12 * 3600000,
  local: preview(),
});
export type Identity = ReturnType<typeof identity>;
export function requireMember(s: State, u: Identity) {
  const m = s.members.find((m) => m.email === u.email);
  check(
    m?.active &&
      m.epoch === u.epoch &&
      u.expires > Date.now() &&
      u.local === preview(),
    "Sign in again",
  );
  return m;
}
export function live(s: State) {
  return (
    !preview() &&
    process.env.ENABLE_SEND === "1" &&
    Date.now() - s.created >= 7 * 86400000
  );
}
export function snapshot(s: State, m: Member, practice = false): ClientState {
  const { token, nylas, jobSearches, ...data } = s;
  const config = nylasConfig();
  const nylasReady =
    !!config &&
    (!nylas ||
      (config.clientId === nylas.clientId && config.region === nylas.region));
  const microsoftReady = !!(process.env.MS_ID && process.env.MS_SECRET);
  const strip = ({ subject, ...rest }: Member) => ({
    ...rest,
    linked: !!subject,
  });
  return {
    ...data,
    releases: !practice && (m.email === admin || m.ship) ? s.releases : undefined,
    bio,
    me: strip(m),
    members: m.email === admin || m.email === owner ? s.members.map(strip) : [],
    audit: m.email === admin || m.email === owner ? s.audit : [],
    preview: preview(),
    mail: nylas
      ? nylasReady && !nylas.revoking && !token
      : !!token && microsoftReady,
    mailProvider: nylas ? "Nylas" : token ? "Microsoft" : null,
    revoking: !!nylas?.revoking,
    nylasReady,
    microsoftReady,
    live: !practice && live(s),
    hosted: process.env.VERCEL === "1",
    productionReleases: process.env.VERCEL_ENV === "production" && !practice,
    shared: sharedWorkspace() && !practice,
    brave: s.searchProviders?.brave ?? !!process.env.BRAVE_KEY,
    serp: s.searchProviders?.serp ?? !!process.env.SERPAPI_KEY,
    cloud: !!(process.env.CF_TOKEN && process.env.CF_ACCOUNT),
    practice,
  };
}
export function audit(s: State, email: string, event: string) {
  s.audit = [
    new Date().toISOString() + " · " + email + " · " + event,
    ...s.audit,
  ].slice(0, 1000);
}
export function undoApprovals(s: State, email?: string) {
  for (const j of s.jobs)
    if (j.stage === "Approved" && (!email || j.approved?.by === email)) {
      j.stage = "Draft";
      delete j.approved;
    }
}
export function access(
  s: State,
  m: Member,
  email: string,
  role: Member["role"],
  active: boolean,
) {
  check(m.email === admin && m.active && email !== admin && email !== owner);
  let t = s.members.find((t) => t.email === email);
  if (!t) {
    check(active);
    t = { email, role, active, delegated: false, epoch: 0 };
    s.members.push(t);
  } else {
    t.active = active;
    t.ship = false;
    t.epoch++;
    t.role = role;
    t.delegated = false;
    undoApprovals(s, email);
  }
  audit(
    s,
    m.email,
    (active ? "Set " + role : "Revoked access") + " · " + email,
  );
}
export function delegate(s: State, m: Member, email: string, enable: boolean) {
  const t = s.members.find((t) => t.email === email);
  check(
    m.email === owner &&
      m.active &&
      t?.role === "Approver" &&
      t.active &&
      t.email !== owner,
  );
  t.delegated = enable;
  if (!canApprove(t)) undoApprovals(s, email);
  audit(
    s,
    m.email,
    (enable ? "Delegated" : "Removed delegation") + " · " + email,
  );
}
export async function close() {
  await globals.careerPool?.end();
  await globals.sharedCareerPool?.end();
}
