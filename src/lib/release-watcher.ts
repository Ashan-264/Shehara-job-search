import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";
import { db } from "./db";
import { releaseSignalToken } from "./release-signal";

const run = promisify(execFile);
const endpoint = "https://shehara-job-search.vercel.app/api/releases";
const repository = "Ashan-264/Shehara-job-search";

export async function watchReleases() {
  let lastId = "";
  let retryAt = 0;
  for (;;) {
    try {
      const response = await fetch(endpoint, {
        headers: { Authorization: "Bearer " + releaseSignalToken() },
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw Error("Release queue unavailable");
      const id: unknown = await response.json();
      if (typeof id === "string" && (id !== lastId || Date.now() >= retryAt)) {
        lastId = id;
        retryAt = Date.now() + 5 * 60000;
        // A cached signal can outlive a claim. Only dispatch for a real queued release.
        const pending = await db(
          (s) => s.releases?.some((r) => r.id === id && r.status === "Queued"),
          false,
          true,
        );
        if (pending) {
          await run(
            "gh",
            [
              "workflow",
              "run",
              "release.yml",
              "--repo",
              repository,
              "--ref",
              "main",
            ],
            { timeout: 30000 },
          );
          console.log("Dashboard release requested from GitHub Actions.");
        }
      }
    } catch {
      console.error(
        "Unable to check or start the dashboard release. Retrying automatically.",
      );
    }
    await sleep(60000);
  }
}
