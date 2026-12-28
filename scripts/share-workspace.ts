// Import once from loopback preview to a new private PostgreSQL workspace.
// Refuse to replace a workspace, copy a practice record or transfer mail grants.
import pg from "pg";
import { isDeepStrictEqual } from "node:util";
import { check, open, seal, preview } from "../src/lib/db";
import { admin, owner, type State } from "../src/lib/model";

async function migrate() {
  const localUrl = process.env.DATABASE_URL,
    remoteUrl = process.env.WORKSPACE_DATABASE_URL;
  check(localUrl && remoteUrl && process.env.WORKSPACE_KEY && preview());
  const remote = new URL(remoteUrl);
  check(
    ["localhost", "127.0.0.1"].includes(new URL(localUrl).hostname) &&
      remote.searchParams.get("sslmode") === "verify-full" &&
      remote.hostname !== new URL(localUrl).hostname,
  );
  const local = new pg.Client({
    connectionString: localUrl,
    connectionTimeoutMillis: 10000,
  });
  const hosted = new pg.Client({
    connectionString: remoteUrl,
    connectionTimeoutMillis: 18000,
  });
  try {
    await local.connect();
    await hosted.connect();
    await local.query("BEGIN");
    await local.query("select pg_advisory_xact_lock(841273)");
    const row = await local.query("select payload from careers where id=$1", [
      "local",
    ]);
    check(row.rowCount === 1);
    const workspace = open<State>(row.rows[0].payload, "local");
    check(
      workspace.members.some((m) => m.active && m.email === admin) &&
        workspace.members.some((m) => m.active && m.email === owner) &&
        !workspace.token &&
        !workspace.nylas,
    );
    await hosted.query("BEGIN");
    await hosted.query(
      "CREATE TABLE IF NOT EXISTS careers (id text primary key, payload text not null)",
    );
    const result = await hosted.query(
      "insert into careers (id,payload) values ($1,$2) on conflict (id) do nothing returning payload",
      ["shared", seal(workspace, "shared")],
    );
    check(result.rowCount === 1, "Destination already has a workspace");
    check(
      isDeepStrictEqual(
        open<State>(result.rows[0].payload, "shared"),
        workspace,
      ),
    );
    await hosted.query("COMMIT");
    await local.query("COMMIT");
    console.log("Verified encrypted workspace copy", {
      jobs: workspace.jobs.length,
      events: workspace.events.length,
      scans: workspace.runs.length,
      accounts: workspace.members.length,
      schedule: workspace.discovery?.end,
    });
  } finally {
    await Promise.allSettled([local.end(), hosted.end()]);
  }
}
migrate().catch((error) => {
  console.error(
    "Import failed",
    error?.code ?? "Check configuration and destination",
  );
  process.exitCode = 1;
});
