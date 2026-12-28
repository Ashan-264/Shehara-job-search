import test from "node:test";
import assert from "node:assert/strict";
import { parseModelOutput } from "../src/lib/ai";
import {
  assess,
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
import { publicURL, parseJob, parseEvents } from "../src/lib/discovery";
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
    { description: "Town planning job. No sponsorship." },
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
  const base = preference.parse(
    JSON.parse(readFileSync("src/app/preferences.json", "utf8")),
  );
  assert.equal(compile(base, "Show jobs closing in 3 days").deadlineDays, 3);
  assert.equal(compile(base, "Use a blue accent").accent, "Blue");
  assert.deepEqual(compile(base, "Run a script"), base);
  assert.throws(() => preference.parse({ ...base, command: "run" }));
});
test("PDF and DOCX outputs", async () => {
  assert.equal((await file("Sample")).subarray(0, 4).toString(), "%PDF");
  assert.equal((await file("Sample", true)).subarray(0, 2).toString(), "PK");
});
