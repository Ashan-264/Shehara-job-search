import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const endpoint = "https://shehara-job-search.vercel.app/api/releases";
const file = join(process.env.RUNNER_TEMP, "dashboard.json");
const op = process.argv[2];

async function call(body) {
  const url = new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
  url.searchParams.set("audience", "fieldwork-release");
  const identity = await fetch(url, {
    headers: {
      Authorization: "Bearer " + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN,
    },
  });
  if (!identity.ok) throw Error("Workflow identity unavailable");
  const jwt = (await identity.json()).value;
  const response = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      Authorization: "Bearer " + jwt,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok)
    throw Error("Production release check failed (" + response.status + ")");
  return response.json();
}

if (op === "claim") {
  const job = await call({ op });
  if (job) {
    writeFileSync(file, JSON.stringify(job), { mode: 0o600 });
    appendFileSync(process.env.GITHUB_OUTPUT, "release=true\n");
  }
} else {
  const { id } = JSON.parse(readFileSync(file, "utf8"));
  if (op === "failed") await call({ op, id });
  else if (op === "publish") {
    const git = (...args) =>
      execFileSync("git", args, { encoding: "utf8" }).trim();
    git("add", "--", "src/app/dashboard-rules.ts", "src/app/preferences.json");
    git(
      "-c",
      "user.name=" + process.env.GITHUB_REPOSITORY_OWNER,
      "-c",
      "user.email=91100091+Ashan-264@users.noreply.github.com",
      "commit",
      "-m",
      "Dashboard release " + id,
    );
    const commit = git("rev-parse", "HEAD");
    await call({ op: "approve", id, commit });
    // A normal fast-forward push rejects an intervening change to main.
    execFileSync("gh", ["auth", "setup-git"]);
    git("push", "origin", "HEAD:refs/heads/main");
    console.log("Waiting for the production app to serve " + commit);
    for (let n = 0; n < 72; n++) {
      await sleep(10000);
      try {
        await call({ op: "live", id });
        console.log("Production confirmed.");
        process.exit(0);
      } catch {
        // Until Vercel promotes the new build the previous deployment refuses this SHA.
      }
    }
    throw Error("Production did not confirm this version within 12 minutes.");
  } else throw Error("Unknown release step");
}
