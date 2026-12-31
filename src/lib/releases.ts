import { z } from "zod";
import prefs from "../app/preferences.json";
import { deployer, type Cmd } from "./actions";
import { requestModel } from "./ai";
import { audit, check, db, Problem, requireMember, type Identity } from "./db";
import type { State, Member, Release } from "./shared";
import {
  preference,
  featureConfig,
  featurePrompt,
  titleExclusion,
  type Config,
} from "./upgrades";

export const current = preference.parse(prefs);
const sha = () => process.env.VERCEL_GIT_COMMIT_SHA;
const serialize = (value: Config) => JSON.stringify(value);
export const productionOps = [
  "buildFeature",
  "publishFeature",
  "restoreFeature",
  "discardFeature",
];
const busy = (r: Release) =>
  ["Queued", "Testing", "Deploying"].includes(r.status);

function access(m: Member) {
  check(deployer(m), "Release permission required");
  check(
    process.env.VERCEL_ENV === "production" && sha(),
    "Use the production workspace.",
  );
}

export function queue(s: State, m: Member, c: Cmd) {
  access(m);
  check(!c.practice);
  const idea = s.chat?.find((i) => i.id === c.id);
  check(idea);
  if (c.op === "discardFeature") {
    check(idea.status === "Review");
    idea.status = "Cancelled";
    delete idea.patch;
    audit(s, m.email, "Discarded proposal · " + idea.id);
    return;
  }
  const versions = (s.releases ??= []);
  check(!versions.some(busy), "A release is already in progress.");
  const base = serialize(current);
  const restore = c.op === "restoreFeature";
  const source = versions.find((r) => r.id === c.value);
  let config: string;
  if (restore) {
    check(source?.idea === idea.id);
    check(
      source && ["Previous", "Live"].includes(source.status) && source.commit,
    );
    config = serialize(preference.parse(JSON.parse(source.config)));
  } else {
    check(
      c.op === "publishFeature" &&
        idea.status === "Review" &&
        idea.patch &&
        idea.patch.startsWith("{") &&
        idea.patch === c.value,
      "Review the latest proposal first.",
    );
    check(
      idea.base === base,
      "The dashboard changed. Discard this proposal and build it again.",
    );
    config = serialize(preference.parse(JSON.parse(idea.patch)));
  }
  check(config !== base, "This version is already active.");
  if (!versions.some((r) => r.config === base && r.status === "Live")) {
    for (const r of versions) if (r.status === "Live") r.status = "Previous";
    versions.unshift({
      id: crypto.randomUUID(),
      idea: idea.id,
      config: base,
      by: m.email,
      at: new Date().toISOString(),
      status: "Live",
      commit: sha(),
    });
  }
  const release: Release = {
    id: crypto.randomUUID(),
    idea: idea.id,
    by: m.email,
    at: new Date().toISOString(),
    status: "Queued",
    config,
    restoredFrom: restore ? source!.id : undefined,
  };
  versions.unshift(release);
  if (!restore) {
    idea.status = "Awaiting tests";
    idea.by = m.email;
  }
  audit(s, m.email, c.op + " · " + release.id);
}

export async function hostedRelease(u: Identity, c: Cmd) {
  check(!c.practice);
  if (c.op !== "buildFeature")
    return db((s) => queue(s, requireMember(s, u), c));

  // Keep the model request outside the workspace transaction and recheck access afterwards.
  const text = await db(
    (s) => {
      access(requireMember(s, u));
      const idea = s.chat?.find((i) => i.id === c.id);
      check(
        idea &&
          ["Suggested", "Failed", "Cancelled", "Rolled back"].includes(
            idea.status,
          ),
      );
      return idea.text;
    },
    false,
    true,
  );
  let result: Config;
  try {
    result =
      titleExclusion(current, text) ??
      featureConfig(
        current,
        await requestModel(
          featurePrompt,
          { base: current, text },
          false,
          process.env.RELEASE_AI_ACCOUNT,
          process.env.RELEASE_AI_TOKEN,
        ),
      );
  } catch (e) {
    if (e instanceof Problem) throw e;
    throw new Problem(
      "AI returned an invalid feature. Try a more specific request.",
    );
  }
  check(
    serialize(result) !== serialize(current),
    "Try a new dashboard view, filter or layout change. Other features need developer review.",
  );
  await db((s) => {
    const m = requireMember(s, u);
    access(m);
    const idea = s.chat?.find((i) => i.id === c.id);
    check(
      idea &&
        idea.text === text &&
        ["Suggested", "Failed", "Cancelled", "Rolled back"].includes(
          idea.status,
        ),
    );
    Object.assign(idea, {
      status: "Review",
      base: serialize(current),
      patch: serialize(result),
      by: m.email,
    });
    delete idea.error;
    audit(s, m.email, "Generated feature · " + idea.id);
  });
}

export const workerMessage = z.discriminatedUnion("op", [
  z.object({ op: z.literal("claim") }),
  z.object({
    op: z.literal("approve"),
    id: z.uuid(),
    commit: z.string().regex(/^[0-9a-f]{40}$/),
  }),
  z.object({ op: z.literal("failed"), id: z.uuid() }),
  z.object({ op: z.literal("live"), id: z.uuid() }),
]);

export function advance(
  s: State,
  run: string,
  head: string,
  msg: z.infer<typeof workerMessage>,
) {
  const release = s.releases?.find(busy);
  if (msg.op === "claim" && !release) return null;
  check(release);
  const idea = s.chat?.find((i) => i.id === release.idea);
  check(idea);
  const permitted = s.members.some(
    (m) => m.email === release.by && deployer(m),
  );
  const fail = (reason: string) => {
    release.status = "Failed";
    if (!release.restoredFrom) {
      idea.status = "Failed";
      idea.error = reason;
    }
    audit(s, release.by, "Release failed · " + release.id);
  };
  if (msg.op === "claim") {
    if (release.status !== "Queued") {
      if (Date.now() - Date.parse(release.at) > 30 * 60000)
        fail("Release timed out. Check GitHub Actions before retrying.");
      return null;
    }
    if (head !== sha() && Date.now() - Date.parse(release.at) < 15 * 60000)
      return null;
    if (!permitted || head !== sha()) {
      fail(
        "Deployment permission or production version changed. Check GitHub before retrying.",
      );
      return null;
    }
    const validated = preference.safeParse(JSON.parse(release.config));
    if (!validated.success) {
      fail(
        "This proposal uses an unsupported filter. Build it again to review the updated settings.",
      );
      return null;
    }
    release.at = new Date().toISOString();
    release.run = run;
    release.status = "Testing";
    if (!release.restoredFrom) idea.status = "Testing";
    return {
      id: release.id,
      config: validated.data,
    };
  }
  check(release.run === run && msg.id === release.id);
  if (msg.op === "failed") {
    fail("Tests or deployment failed. Open the GitHub run for details.");
    return null;
  }
  if (msg.op === "approve") {
    check(release.status === "Testing" && permitted && head === sha());
    release.status = "Deploying";
    if (!release.restoredFrom) idea.status = "Deploying";
    release.commit = msg.commit;
    return null;
  }
  check(
    release.status === "Deploying" &&
      release.commit === sha() &&
      serialize(current) === release.config,
  );
  for (const r of s.releases!) if (r.status === "Live") r.status = "Previous";
  for (const i of s.chat!) if (i.status === "Live") i.status = "Superseded";
  release.status = "Live";
  if (!release.restoredFrom) idea.status = "Live";
  else {
    const restored = s.releases!.find((r) => r.id === release.restoredFrom);
    const original = s.chat!.find((i) => i.id === restored?.idea);
    if (original && original.patch === release.config) original.status = "Live";
  }
  audit(s, release.by, "Live · " + release.commit);
  return null;
}
