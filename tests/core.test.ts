import test from "node:test";
import assert from "node:assert/strict";
import { parseModelOutput } from "../src/lib/ai";
import {
  assess,
  dailyPicks,
  scanStatus,
  sponsorStatus,
  review,
  same,
  admin,
  owner,
  canApprove,
  later,
  sponsorship,
  roles,
} from "../src/lib/model";
import {
  access,
  delegate,
  practiceState,
  identity,
  requireMember,
  snapshot,
} from "../src/lib/db";
import {
  command,
  approve,
  change,
  validateSend,
  save,
  deployer,
} from "../src/lib/actions";
import { tourTopics } from "../src/lib/tour";
import {
  publicURL,
  parseJob,
  parseEvents,
  councilLinks,
  victoriaEvents,
} from "../src/lib/discovery";
import { preference, compile } from "../src/lib/upgrades";
import { file } from "../src/lib/files";
import { readFileSync } from "node:fs";
test("accepts structured Workers AI output and JSON text", () => {
  const result = { ready: true };
  const json = JSON.stringify(result);
  for (const value of [result, json, "```json\n" + json + "\n```"]) {
    assert.deepEqual(parseModelOutput(value), result);
  }
  for (const value of [null, undefined, ["text"], "[]", "no json"]) {
    assert.throws(() => parseModelOutput(value));
  }
});
test("sponsorship phrases and 100 combinations of surrounding text", () => {
  const phrases = [
    "Visa sponsorship available.",
    "Visa sponsorship considered for eligible applicants.",
    "We can sponsor the right candidate.",
    "We offer visa sponsorship.",
    "482 sponsorship is available.",
    "No sponsorship available.",
    "Visa sponsorship is not available.",
    "We cannot sponsor candidates.",
    "We offer conference sponsorship.",
    "The employer previously offered sponsorship.",
  ];
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 10; j++) {
      const ok = i < 5 && j !== 9;
      assert.equal(
        !!sponsorship(
          "Planning vacancy " +
            j +
            ". " +
            phrases[i] +
            (j === 9
              ? " Australian citizens or permanent residents only."
              : " Competitive conditions."),
        ),
        ok,
        phrases[i] + j,
      );
    }
});
test("role and location gates, deadlines, duplicate imports", () => {
  const j = practiceState().jobs[0];
  for (const v of [
    { location: "London, UK" },
    { deadline: later(-2) },
    { title: "Financial Planning Officer" },
  ])
    assert.throws(() => assess({ ...j, ...v }));
  assert.ok(same(j, { ...j, url: j.url + "?utm_source=thing" }));
});
test("grant, revoke, owner protection and stale sessions", () => {
  const s = practiceState(),
    [root, candidate, reviewer] = s.members;
  assert.equal(root.email, admin);
  assert.equal(candidate.email, owner);
  const email = "person@example.org";
  assert.throws(() => access(s, reviewer, email, "Viewer", true));
  assert.throws(() => access(s, root, admin, "Editor", false));
  assert.throws(() => access(s, root, owner, "Editor", false));
  change(
    s,
    root,
    command.parse({
      op: "account",
      email,
      value: { role: "Viewer", active: true, ship: true },
    }),
  );
  const t = s.members.at(-1)!;
  const u = identity(t);
  assert.ok(deployer(t));
  assert.equal(snapshot(s, t).members.length, 0);
  assert.throws(() =>
    change(s, t, command.parse({ op: "profile", value: s.profile })),
  );
  change(s, t, command.parse({ op: "suggest", value: "Make a change" }));
  assert.equal(s.chat?.length, 1);
  access(s, root, email, "Viewer", false);
  assert.throws(() => requireMember(s, u));
  assert.ok(!deployer(t));
  assert.throws(() =>
    change(s, reviewer, command.parse({ op: "deploy", id: s.chat![0].id })),
  );
});
test("profile verification, delegation, version and duplicate protections", () => {
  const s = practiceState(),
    [root, candidate, reviewer] = s.members,
    j = s.jobs[0];
  assert.throws(() => approve(s, j, candidate));
  s.profile.verified = true;
  s.profile.rights = "Confirmed";
  s.profile.expiry = later(7);
  assert.throws(() => approve(s, j, root));
  assert.throws(() => approve(s, j, reviewer));
  assert.throws(() => delegate(s, root, reviewer.email, true));
  delegate(s, candidate, reviewer.email, true);
  assert.ok(canApprove(reviewer));
  approve(s, j, reviewer);
  validateSend(s, j, reviewer);
  assert.throws(() => validateSend(s, j, candidate));
  save(j, { ...j.docs, email: "Changed" });
  assert.throws(() => validateSend(s, j, reviewer));
  approve(s, j, reviewer);
  delegate(s, candidate, reviewer.email, false);
  assert.equal(j.stage, "Draft");
  j.docs.letter += " I am an Australian citizen.";
  assert.ok(review(j).issues.length > 0);
  assert.throws(() => approve(s, j, candidate));
});
test("private addresses and restricted job boards rejected before fetching", () => {
  for (const url of [
    "http://localhost",
    "https://127.0.0.1/test",
    "https://www.councildirect.com.au/jobs",
    "https://www.seek.com.au/job",
    "https://user:pass@foo.example.com",
    "https://a.example.com:9000/",
  ])
    assert.throws(() => publicURL(url));
});
test("structured sources and event date handling", () => {
  const job = parseJob(
    '<script type="application/ld+json">' +
      JSON.stringify({
        "@type": "JobPosting",
        title: "Town Planner",
        description: "Visa sponsorship available.",
        hiringOrganization: { name: "Company" },
        jobLocation: {
          address: { addressLocality: "Melbourne", addressRegion: "VIC" },
        },
      }) +
      "</script>",
    "https://example.org",
  );
  assert.equal(job.company, "Company");
  assert.equal(job.location, "Melbourne, VIC");
  assert.equal(
    parseEvents(
      '<div class="event-card"><p class="date">22</p><p class="month">Jan</p><p class="year">2099</p><p class="title"><a href="/event">VIC planning</a></p><p class="location">Melbourne</p></div>',
    ).length,
    1,
  );
});
test("controlled deployment and practice read schema", () => {
  assert.equal(command.parse({ op: "read", practice: true }).practice, true);
  const deployed = preference.parse(
    JSON.parse(readFileSync("src/app/preferences.json", "utf8")),
  );
  const base = { ...deployed, panels: [] };
  assert.equal(compile(base, "Show jobs closing in 3 days").deadlineDays, 3);
  assert.equal(compile(base, "Use a blue accent").accent, "Blue");
  assert.deepEqual(compile(base, "Run a script"), base);
  assert.throws(() => preference.parse({ ...base, command: "run" }));
});
test("PDF and DOCX outputs", async () => {
  assert.equal((await file("Sample")).subarray(0, 4).toString(), "%PDF");
  assert.equal((await file("Sample", true)).subarray(0, 2).toString(), "PK");
});

import {
  googleJobs,
  reserveJobSearch,
  searchResults,
} from "../src/lib/job-search";
import {
  newSchedule,
  braveLimit,
  claimMorning,
  finishMorning,
  hasEnded,
  morningDue,
  morningCron,
} from "../src/lib/scan-schedule";
import {
  authorizationUrl,
  checkNylasSetup,
  exchangeGrant,
  prepareNylas,
  revokeGrant,
  verifyGrant,
} from "../src/lib/nylas";
import { approvedDelivery } from "../src/lib/delivery";
import { draft } from "../src/lib/model";

test("Google Jobs needs an application link and distinguishes sponsorship status", () => {
  const row = {
    title: "Graduate Town Planner",
    company_name: "Banksia",
    location: "Melbourne VIC, Australia",
    description:
      "Town planning and GIS mapping for local development applications. Visa sponsorship available.",
    apply_options: [
      { link: "https://www.seek.com.au/job/245" },
      { link: "https://banksia.example.org/jobs/123" },
    ],
  };
  const jobs = googleJobs({
    jobs_results: [
      null,
      row,
      { ...row, location: "Victoria, Canada" },
      { ...row, title: "Financial Planner" },
      { ...row, apply_options: [{ link: "http://localhost" }] },
      {
        ...row,
        description: "Town planning role. Visa sponsorship is not available.",
      },
    ],
  });
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].url, row.apply_options[1].link);
  const ready = draft(jobs[0], practiceState().profile);
  assert.equal(ready.stage, "Draft");
  assert.match(ready.docs.letter, /Banksia/);
  assert.equal(assess(jobs[1]).sponsorStatus, "unavailable");
  assert.deepEqual(
    googleJobs({ error: "Google hasn't returned any results for this query." }),
    [],
  );
  assert.throws(() => googleJobs({ error: "Auth error" }));
});

test("Australian search uses original web links, drops snippets and restricted pages", () => {
  const result = searchResults({
    organic_results: [
      {
        link: "https://careers.example.org/job/a#here",
        snippet: "Visa sponsorship available.",
      },
      { link: "https://careers.example.org/job/a#same" },
      { link: "https://www.seek.com.au/job/123" },
      { link: "https://127.0.0.1/job" },
      { link: "https://jobs.example.org/role.pdf" },
      null,
    ],
  });
  assert.deepEqual(result, {
    links: ["https://careers.example.org/job/a"],
    vacancies: [],
  });
  assert.deepEqual(
    searchResults({
      error: "Google hasn't returned any results for this query.",
    }),
    { links: [], vacancies: [] },
  );
  assert.throws(() => searchResults({ error: "Invalid account" }));
});

test("31 Melbourne mornings use 248 unique daily slots and leave two test searches", () => {
  assert.equal(morningCron, "0 6 * * *");
  const s = practiceState();
  const setup = new Date("2026-12-28T15:00:00Z");
  s.discovery = newSchedule(setup);
  assert.equal(s.discovery.start, "2026-12-29");
  assert.equal(s.discovery.end, "2027-01-28");
  assert.ok(reserveJobSearch(s, undefined, setup));
  assert.ok(reserveJobSearch(s, undefined, setup));
  assert.equal(reserveJobSearch(s, undefined, setup), null);
  for (let day = 0; day < 31; day++) {
    const now = new Date(Date.parse("2026-12-28T19:00:00Z") + day * 86400000);
    const at = now.getTime();
    assert.equal(morningDue(s.discovery, new Date(at - 1)), false);
    assert.ok(claimMorning(s.discovery, now));
    assert.equal(claimMorning(s.discovery, now), false);
    const terms = Array.from({ length: 8 }, () => reserveJobSearch(s, at, now));
    assert.equal(new Set(terms).size, 8);
    assert.ok(terms.every(Boolean));
    assert.equal(reserveJobSearch(s, at, now), null);
    finishMorning(s.discovery, at);
    assert.equal(morningDue(s.discovery, new Date(at + 3600000)), false);
    // Simulated worker restart from persisted state.
    s.discovery = structuredClone(s.discovery);
  }
  assert.equal(s.discovery.used, 248);
  assert.equal(s.jobSearches?.length, 250);
  assert.ok(hasEnded(s.discovery, new Date("2027-01-27T19:01:00Z")));
  assert.equal(
    claimMorning(s.discovery, new Date("2027-01-28T19:00:00Z")),
    false,
  );
});

test("Melbourne schedule follows daylight saving, recovers a missed start and preserves the daily budget", () => {
  const s = practiceState();
  const plan = (s.discovery = newSchedule(new Date("2026-10-01T22:00:00Z")));
  assert.equal(plan.start, "2026-10-03");
  assert.equal(morningDue(plan, new Date("2026-10-02T19:59:59Z")), false);
  assert.ok(morningDue(plan, new Date("2026-10-02T20:00:00Z")));
  assert.equal(morningDue(plan, new Date("2026-10-03T18:59:59Z")), false);
  assert.ok(morningDue(plan, new Date("2026-10-03T19:00:00Z")));
  const late = new Date("2026-10-03T21:30:00Z");
  assert.ok(claimMorning(plan, late));
  const claim = plan.claimedAt!;
  assert.ok(reserveJobSearch(s, claim, late));
  const retry = new Date(late.getTime() + 30 * 60000);
  assert.ok(claimMorning(plan, retry));
  assert.equal(reserveJobSearch(s, claim, retry), null);
  assert.equal(plan.dayUsed, 1);
  finishMorning(plan, claim);
  assert.equal(plan.claimedAt, retry.getTime());
  assert.equal(morningDue(plan, new Date("2026-12-01T01:00:00Z")), false);
});

test("Nylas checks the owner and grant, sends only the approved payload and handles uncertain responses", async (t) => {
  const env = process.env;
  process.env = {
    ...env,
    APP_ORIGIN: "https://careers.example.org",
    NYLAS_CLIENT_ID: "test-app",
    NYLAS_API_KEY: "test-secret",
    NYLAS_REGION: "eu",
    LOCAL_PREVIEW: "0",
    ENABLE_SEND: "1",
  };
  t.after(() => {
    process.env = env;
  });
  const url = new URL(authorizationUrl("opaque-state"));
  assert.equal(url.origin, "https://api.eu.nylas.com");
  assert.equal(url.searchParams.get("state"), "opaque-state");
  assert.equal(url.searchParams.get("provider"), "microsoft");
  assert.equal(url.searchParams.get("scope"), "Mail.ReadWrite Mail.Send");
  assert.equal(
    url.searchParams.get("redirect_uri"),
    "https://careers.example.org/api/nylas/callback",
  );
  assert.equal(url.href.includes("test-secret"), false);
  let sends = 0,
    revokes = 0;
  const grant = {
    id: "private-grant",
    email: owner,
    provider: "microsoft",
    grant_status: "valid",
    scope: ["Mail.ReadWrite", "Mail.Send"],
  };
  const fake = t.mock.method(
    globalThis,
    "fetch",
    async (input: string, init: RequestInit) => {
      const uri = new URL(input);
      assert.equal(uri.origin, url.origin);
      assert.equal(init.redirect, "error");
      if (uri.pathname === "/v3/connect/token") {
        assert.equal(
          JSON.parse(String(init.body)).client_secret,
          "test-secret",
        );
        return Response.json({
          grant_id: grant.id,
          provider: grant.provider,
          email: grant.email,
        });
      }
      assert.equal(
        new Headers(init.headers).get("authorization"),
        "Bearer test-secret",
      );
      if (uri.pathname === "/v3/applications")
        return Response.json({ data: { application_id: "test-app" } });
      if (uri.pathname === "/v3/applications/redirect-uris")
        return Response.json({
          data: [{ url: url.searchParams.get("redirect_uri") }],
        });
      if (uri.pathname === "/v3/connectors")
        return Response.json({
          data: [{ provider: "microsoft", scope: grant.scope }],
        });
      if (uri.pathname === "/v3/grants/private-grant/messages/send") {
        sends++;
        assert.equal(init.method, "POST");
        assert.deepEqual(JSON.parse(String(init.body)), {
          subject: "Application",
          body: "Hello &lt;team&gt; &amp; HR<br>Regards",
          to: [{ email: "hr@example.org" }],
          attachments: [
            {
              filename: "letter.pdf",
              content_type: "application/pdf",
              content: "cGRm",
            },
          ],
        });
        return Response.json({ data: sends === 1 ? { id: "message" } : {} });
      }
      assert.equal(uri.pathname, "/v3/grants/private-grant");
      if (init.method === "DELETE") {
        revokes++;
        return new Response(null, { status: 204 });
      }
      return Response.json({ data: grant });
    },
  );
  await checkNylasSetup();
  const s = practiceState(),
    [root, candidate] = s.members;
  s.nylas = await exchangeGrant("code");
  const publicState = snapshot(s, root);
  assert.equal(publicState.mailProvider, "Nylas");
  assert.ok(!JSON.stringify(publicState).includes("private-grant"));
  assert.ok(!("nylas" in publicState) && !("token" in publicState));
  const mail = {
    subject: "Application",
    text: "Hello <team> & HR\nRegards",
    to: "hr@example.org",
    files: [{ name: "letter.pdf", contentBytes: "cGRm" }],
  };
  grant.email = "wrong@example.org";
  await assert.rejects(() => prepareNylas(s.nylas!, mail));
  grant.email = owner;
  grant.provider = "google";
  await assert.rejects(() => verifyGrant(s.nylas!));
  grant.provider = "microsoft";
  grant.grant_status = "invalid";
  await assert.rejects(() => verifyGrant(s.nylas!));
  grant.grant_status = "valid";
  await assert.rejects(() =>
    prepareNylas(s.nylas!, { ...mail, text: "a".repeat(3000000) }),
  );
  assert.equal(sends, 0);
  const j = s.jobs[0];
  j.docs.to = mail.to;
  s.profile.verified = true;
  s.profile.expiry = later(10);
  s.profile.rights = "Test";
  const c = command.parse({
    op: "send",
    id: j.id,
    rev: j.revision,
    value: true,
  });
  const u = identity(candidate);
  assert.throws(() => approvedDelivery(s, c, u));
  s.created -= 8 * 86400000;
  assert.throws(() => approvedDelivery(s, c, u));
  approve(s, j, candidate);
  assert.throws(() => approvedDelivery(s, { ...c, practice: true }, u));
  assert.throws(() => approvedDelivery(s, { ...c, value: false }, u));
  assert.throws(() => approvedDelivery(s, c, identity(root)));
  assert.throws(() => approvedDelivery(s, { ...c, rev: j.revision + 1 }, u));
  s.nylas.revoking = true;
  assert.throws(() => approvedDelivery(s, c, u));
  delete s.nylas.revoking;
  const connection = approvedDelivery(s, c, u).nylas!;
  const deliver = await prepareNylas(connection, mail);
  assert.equal(sends, 0);
  assert.equal(await deliver(), true);
  assert.equal(sends, 1);
  assert.equal(await (await prepareNylas(connection, mail))(), false);
  j.stage = "Sending";
  assert.throws(() => approvedDelivery(s, c, u));
  await revokeGrant(connection);
  assert.equal(revokes, 1);
  assert.ok(fake.mock.callCount() > 8);
  process.env.NYLAS_REGION = "untrusted";
  assert.throws(() => authorizationUrl("state"));
});

import { createHash, randomBytes } from "node:crypto";
import { hostedKeyEnabled, hostedKeyRole } from "../src/lib/auth";
import { open, seal } from "../src/lib/db";
import { candidateProfile } from "../src/lib/hosted-profile";
test("hosted keys are scoped to unique accounts and require HTTPS", (t) => {
  const env = process.env;
  const key = randomBytes(32).toString("base64url");
  const candidateKey = randomBytes(32).toString("base64url");
  const developerKey = randomBytes(32).toString("base64url");
  process.env = {
    ...env,
    APP_ORIGIN: "https://example.org",
    LOCAL_PREVIEW: "0",
    HOSTED_ADMIN_HASH: createHash("sha256").update(key).digest("hex"),
    HOSTED_DEVELOPER_HASH: createHash("sha256")
      .update(developerKey)
      .digest("hex"),
    HOSTED_CANDIDATE_HASH: createHash("sha256")
      .update(candidateKey)
      .digest("hex"),
  };
  t.after(() => {
    process.env = env;
  });
  assert.equal(hostedKeyRole(key), "admin");
  assert.equal(hostedKeyRole(candidateKey), "candidate");
  assert.equal(hostedKeyRole(developerKey), "developer");
  const originalDeveloper = process.env.HOSTED_DEVELOPER_HASH;
  process.env.HOSTED_DEVELOPER_HASH = process.env.HOSTED_ADMIN_HASH;
  assert.equal(hostedKeyRole(key), null);
  assert.equal(hostedKeyRole(developerKey), null);
  process.env.HOSTED_DEVELOPER_HASH = originalDeveloper;
  process.env.HOSTED_CANDIDATE_HASH = process.env.HOSTED_ADMIN_HASH;
  assert.equal(hostedKeyRole(key), null);
  process.env.HOSTED_CANDIDATE_HASH = createHash("sha256")
    .update(candidateKey)
    .digest("hex");
  assert.ok(!hostedKeyRole(randomBytes(32).toString("base64url")));
  assert.ok(!hostedKeyRole(""));
  assert.ok(!hostedKeyRole({}));
  process.env.APP_ORIGIN = "http://127.0.0.1:3415";
  assert.ok(!hostedKeyRole(developerKey));
  assert.ok(!hostedKeyEnabled());
  assert.ok(!hostedKeyRole(key));
  assert.ok(!hostedKeyRole(candidateKey));
  process.env.APP_ORIGIN = "https://example.org";
  delete process.env.HOSTED_ADMIN_HASH;
  delete process.env.HOSTED_CANDIDATE_HASH;
  assert.ok(hostedKeyEnabled());
  assert.equal(hostedKeyRole(developerKey), "developer");
});

test("shared workspace and session encryption keys are independent", (t) => {
  const env = process.env;
  process.env = {
    ...env,
    APP_KEY: randomBytes(32).toString("hex"),
    WORKSPACE_KEY: randomBytes(32).toString("hex"),
    VERCEL_ENV: "production",
  };
  t.after(() => {
    process.env = env;
  });
  const payload = seal({ ok: true }, "shared");
  const session = seal({ ok: true }, "session");
  process.env.APP_KEY = randomBytes(32).toString("hex");
  assert.throws(() => open(session, "session"));
  assert.deepEqual(open(payload, "shared"), { ok: true });
  process.env.WORKSPACE_KEY = randomBytes(32).toString("hex");
  assert.throws(() => open(payload, "shared"));
  delete process.env.FIELDWORK_PROFILE;
  assert.throws(() => candidateProfile(), /profile is missing/);
});

test("tour respects membership, mailbox availability and release environment", () => {
  const s = practiceState();
  const [admin, candidate, other] = s.members;
  const adminView = snapshot(s, admin);
  const topics = tourTopics({ ...adminView, hosted: true });
  assert.ok(topics.some((t) => t.id === "accounts"));
  assert.match(topics.at(-1)!.steps[2], /GitHub/);
  assert.equal(new Set(topics.map((t) => t.id)).size, topics.length);
  const viewer = tourTopics({
    ...snapshot(s, other),
    me: { ...other, role: "Viewer", delegated: false },
    live: false,
  });
  assert.ok(!viewer.some((t) => ["accounts", "import"].includes(t.id)));
  assert.match(
    viewer.find((t) => t.id === "submit")!.steps[1],
    /currently off/,
  );
  const owner = tourTopics({
    ...snapshot(s, candidate),
    mail: true,
    live: true,
  });
  assert.match(
    owner.find((t) => t.id === "accounts")!.steps[1],
    /Delegate approval/,
  );
  assert.match(owner.find((t) => t.id === "submit")!.steps[1], /24 hours/);
});

test("daily picks prefer new vacancies, show earlier jobs separately and avoid padding", () => {
  const j = practiceState().jobs[0];
  const day = "2027-01-01";
  const jobs = Array.from({ length: 25 }, (_, i) => ({
    ...j,
    id: String(i),
    found: day,
    posted: day,
    deadline: day,
    sent: undefined,
    stage: "Draft" as const,
    score: i,
    quote: "",
    sponsorStatus: "unconfirmed" as const,
  }));
  const positive = {
    ...jobs[0],
    quote: "We offer visa sponsorship.",
    sponsorStatus: "offered" as const,
  };
  assert.equal(sponsorStatus({ quote: positive.quote }), "offered");
  const { picks, fresh } = dailyPicks([positive, ...jobs.slice(1)], day);
  assert.equal(fresh.length, 25);
  assert.equal(picks.length, 20);
  assert.equal(picks[0].id, "0");
  assert.equal(picks[1].id, "24");
  const short = dailyPicks(
    [
      positive,
      { ...jobs[1], found: "2026-12-30" },
      { ...jobs[2], sent: day },
      { ...jobs[3], stage: "Dismissed" },
      { ...jobs[4], deadline: "2026-12-30" },
      { ...jobs[5], posted: "2026-10-01", deadline: "" },
      { ...jobs[6], title: "EOI - Town Planner" },
      { ...jobs[7], title: "Expression of Interest - Graduate Planner" },
    ],
    day,
  );
  assert.equal(short.fresh.length, 1);
  assert.equal(short.picks.length, 2);
  for (const text of [
    "No sponsorship.",
    "We cannot sponsor applicants.",
    "Visa sponsorship is not available.",
  ]) {
    const item = assess({ ...j, description: "Town planning job. " + text });
    assert.equal(item.sponsorStatus, "unavailable");
    assert.equal(item.quote, "");
  }
  assert.equal(
    assess({ ...j, description: "Town planning job." }).sponsorStatus,
    "unconfirmed",
  );
  assert.throws(() => assess({ ...j, location: "Seattle WA, USA" }));
});

test("manual search is idempotent, restricted and preserves the scheduled budget", () => {
  const s = practiceState();
  const cmd = command.parse({ op: "scan" });
  const admin = s.members[0];
  assert.throws(() => change(s, { ...admin, role: "Viewer" }, cmd));
  assert.throws(() => change(s, admin, { ...cmd, practice: true }));
  change(s, admin, cmd);
  change(s, admin, cmd);
  assert.equal(scanStatus(s), "Queued");
  s.scanRequested = false;
  s.scanStarted = Date.now();
  change(s, admin, cmd);
  assert.equal(s.scanRequested, false);
  assert.equal(scanStatus(s), "Running");
  assert.equal(scanStatus(s, s.scanStarted + 1_600_001), "Idle");
  const now = new Date("2026-12-28T15:00:00Z"),
    plan = newSchedule(now);
  assert.equal(braveLimit(plan, false, now), 21);
  assert.equal(braveLimit(plan, true, now), 25);
  plan.lastMorning = plan.start;
  assert.equal(braveLimit(plan, false, now), 25);
});

test("public calendars reject stale and distant events, and directories select planning adverts", () => {
  const card = (location: string, date: string) =>
    '<div class="events-content"><h3 class="event-title">Industry talk</h3><div class="event-date"><p>' +
    date +
    ' February 2027 08:00 AM</p></div><div class="event-location"><p>' +
    location +
    '</p></div><a href="/eventregistrationenquiry/">Details</a></div>';
  const results = victoriaEvents(
    card("Melbourne", "11th") +
      card("Sydney", "15th") +
      card("Melbourne", "12th") +
      card("Melbourne", "4th"),
    "UDIA",
    "2027-02-06",
  );
  assert.equal(results.length, 2);
  assert.notEqual(results[0].url, results[1].url);
  assert.deepEqual(
    councilLinks(
      '<a href="/job/graduate-town-planner/">Role</a><a href="/job/graduate-town-planner/">Duplicate</a><a href="/job/lifeguard">Other</a><a href="https://different.org/job/town-planner/">External</a>',
      "https://jobs.example.org/",
    ),
    ["https://jobs.example.org/job/graduate-town-planner/"],
  );
});

test("recognises planning specialisations and collapses cross-posted council roles", () => {
  const j = {
    ...practiceState().jobs[0],
    company: "Hills Shire Council",
    title: "Senior Development Assessment Planner",
    posted: later(-6),
    deadline: later(3),
    location: "Hills, New South Wales, AU",
  };
  assert.ok(
    same(j, {
      ...j,
      url: "https://public.example.org/council-1",
      title: j.title + " - copy",
      location: "NSW, AU",
      deadline: later(6),
    }),
  );
  assert.ok(
    !same(j, {
      ...j,
      url: "https://public.example.org/council-2",
      posted: later(10),
      deadline: later(28),
    }),
  );
  assert.ok(
    same(
      { ...j, title: "EOI - Planning Officer" },
      {
        ...j,
        title: "Expressions of interest - Planning Officer",
        url: "https://public.example.org/other",
      },
    ),
  );
  for (const [title, description] of [
    [
      "Graduate Town Planner",
      "Planning assessments for residential development.",
    ],
    [
      "Contributions Planner",
      "Manage development applications and town planning strategy.",
    ],
    ["Manager Planning", "Lead statutory planning across the council."],
    ["Planning Officer", "Assessing individual planning applications."],
  ])
    assert.equal(
      assess({ ...j, title, description }).sponsorStatus,
      "unconfirmed",
    );
  assert.throws(() =>
    assess({
      ...j,
      title: "Manager Planning",
      description: "Coordinate a production team.",
    }),
  );
});
test("prefers a planning advert and an explicit application deadline over a feed expiry", () => {
  const vacancy = {
    "@type": "JobPosting",
    title: "Town Planner",
    description: "Applications close Friday 10 January 2031. Town planning.",
    validThrough: "2031-01-14",
  };
  const result = parseJob(
    '<script type="application/ld+json">' +
      JSON.stringify([{ ...vacancy, title: "Architect" }, vacancy]) +
      "</script>",
    "https://public.example.org/careers/",
  );
  assert.equal(result.title, vacancy.title);
  assert.equal(result.deadline, "2031-01-10");
});
