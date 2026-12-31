import assert from "node:assert/strict";
import test from "node:test";
import { practiceState } from "../src/lib/db";
import { command, change } from "../src/lib/actions";
import { queue, advance, current } from "../src/lib/releases";
import {
  featureConfig,
  matchesFeature,
  generate,
  titleExclusion,
} from "../src/lib/upgrades";
import { matchesJobTitle, dailyPicks } from "../src/lib/shared";

test("exclude a word from open job titles before selecting daily picks", () => {
  const base = { ...current, excludeTitleWords: ["director"] };
  const config = titleExclusion(base, "Hide roles with Senior in the title")!;
  assert.deepEqual(
    titleExclusion(base, "Exclude jobs with manager name")?.excludeTitleWords,
    ["director", "manager"],
  );
  assert.deepEqual(config.excludeTitleWords, ["director", "senior"]);
  assert.deepEqual(config.panels, base.panels);
  assert.equal(
    matchesJobTitle("SENIOR Planner", config.excludeTitleWords),
    false,
  );
  assert.equal(
    matchesJobTitle("Planner (Senior)", config.excludeTitleWords),
    false,
  );
  assert.equal(
    matchesJobTitle("Seniority Officer", config.excludeTitleWords),
    true,
  );
  const day = "2026-12-31";
  const job = {
    ...practiceState().jobs[0],
    found: day,
    deadline: day,
    stage: "Draft" as const,
    sent: undefined,
    description: "Reports to a senior planner",
  };
  const jobs = ["Senior Planner", "Planner"].map((title) => ({
    ...job,
    title,
  }));
  const visible = jobs.filter((j) =>
    matchesJobTitle(j.title, config.excludeTitleWords),
  );
  assert.deepEqual(
    dailyPicks(visible, day).picks.map((j) => j.title),
    ["Planner"],
  );
  assert.throws(() =>
    featureConfig(base, {
      panels: [{ title: "All", filter: "all", keyword: "-senior" }],
    }),
  );
  assert.equal(matchesJobTitle("Senior Planner", []), true);
});

test("AI panels combine filters and reject arbitrary source", () => {
  const panel = {
    title: "Local",
    filter: "all",
    view: "count",
    city: "Melbourne",
    min: 75,
    savedOnly: true,
  };
  const config = featureConfig(current, { panels: [panel] });
  const j = {
    ...practiceState().jobs[0],
    location: "Melbourne",
    score: 82,
    saved: true,
  };
  assert.equal(matchesFeature(j, config.panels[0]), true);
  assert.equal(matchesFeature({ ...j, saved: false }, config.panels[0]), false);
  assert.equal(matchesFeature({ ...j, score: 74 }, config.panels[0]), false);
  assert.match(generate(config), /matchesFeature/);
  assert.throws(() =>
    featureConfig(current, { panels: [{ ...panel, source: "arbitrary" }] }),
  );
  assert.throws(() =>
    featureConfig(current, { panels: [{ ...panel, min: 101 }] }),
  );
  assert.throws(() => featureConfig(current, { action: "execute" }));
});

test("only the reviewed version can be released, confirmed and restored", () => {
  const s = practiceState(),
    [manager, user] = s.members;
  change(s, manager, command.parse({ op: "suggest", value: "New overview" }));
  const idea = s.chat!.at(-1)!;
  const config = featureConfig(current, { showEvents: !current.showEvents });
  Object.assign(idea, {
    status: "Review",
    base: JSON.stringify(current),
    patch: JSON.stringify(config),
  });
  const cmd = command.parse({
    op: "publishFeature",
    id: idea.id,
    value: idea.patch,
  });
  const before = "1".repeat(40),
    after = "2".repeat(40);
  process.env.VERCEL_ENV = "production";
  process.env.VERCEL_GIT_COMMIT_SHA = before;
  assert.throws(() => queue(s, user, cmd));
  assert.throws(() => queue(s, manager, { ...cmd, practice: true }));
  assert.throws(() => queue(s, manager, { ...cmd, value: "{}" }));
  assert.throws(() => queue(s, manager, { ...cmd, id: "unknown" }));
  queue(s, manager, cmd);
  const [version, base] = s.releases!;
  assert.equal(base.commit, before);
  assert.throws(() => queue(s, manager, cmd));
  const job = advance(s, "123", before, { op: "claim" })!;
  assert.equal(idea.status, "Testing");
  assert.deepEqual(job.config, config);
  assert.equal(advance(s, "124", before, { op: "claim" }), null);
  const approve = { op: "approve", id: version.id, commit: after } as const;
  assert.throws(() => advance(s, "124", before, approve));
  manager.active = false;
  assert.throws(() => advance(s, "123", before, approve));
  manager.active = true;
  advance(s, "123", before, approve);
  assert.equal(idea.status, "Deploying");
  assert.throws(() =>
    advance(s, "123", before, { op: "live", id: version.id }),
  );
  assert.equal(base.status, "Live");
  const initial = structuredClone(current);
  try {
    Object.assign(current, config);
    process.env.VERCEL_GIT_COMMIT_SHA = after;
    advance(s, "123", before, { op: "live", id: version.id });
    assert.equal(version.status, "Live");
    assert.equal(base.status, "Previous");
    const restore = { ...cmd, op: "restoreFeature", value: base.id };
    queue(s, manager, restore);
    const undo = advance(s, "125", after, { op: "claim" })!;
    assert.deepEqual(undo.config, initial);
    advance(s, "125", after, { op: "failed", id: undo.id });
    assert.equal(version.status, "Live");
    queue(s, manager, restore);
    const retry = advance(s, "126", after, { op: "claim" })!;
    const rollback = "3".repeat(40);
    advance(s, "126", after, { op: "approve", id: retry.id, commit: rollback });
    process.env.VERCEL_GIT_COMMIT_SHA = rollback;
    Object.assign(current, initial);
    advance(s, "126", after, { op: "live", id: retry.id });
    assert.equal(s.releases![0].commit, rollback);
    assert.equal(s.releases![0].status, "Live");
    assert.equal(version.status, "Previous");
  } finally {
    Object.assign(current, initial);
    delete process.env.VERCEL_ENV;
    delete process.env.VERCEL_GIT_COMMIT_SHA;
  }
});
