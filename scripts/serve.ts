import "dotenv/config";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { createServer, request } from "node:http";
import {
  cp,
  mkdir,
  readFile,
  writeFile,
  rename,
  symlink,
  rm,
} from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import {
  db,
  check,
  preview,
  audit,
  origin,
  sharedWorkspace,
} from "../src/lib/db";
import { deployer } from "../src/lib/actions";
import { propose } from "../src/lib/proposal";
import { preference, diff, generate } from "../src/lib/upgrades";
import type { State, Suggestion } from "../src/lib/model";
const path = "src/app/preferences.json",
  host = "127.0.0.1";
const rules = "src/app/dashboard-rules.ts";
const next = resolve("node_modules/next/dist/bin/next");
const config = async () =>
  preference.parse(JSON.parse(await readFile(path, "utf8")));
function start(port: number, cwd: string) {
  return spawn(
    process.execPath,
    [next, "start", "-H", host, "-p", String(port)],
    { cwd, stdio: "inherit" },
  );
}
let port = 3416,
  web = start(port, process.cwd()),
  candidate: ChildProcess | undefined;
async function ping(p: number) {
  for (let n = 0; n < 60; n++) {
    try {
      if (
        (
          await fetch("http://" + host + ":" + p, {
            signal: AbortSignal.timeout(1500),
          })
        ).ok
      )
        return;
    } catch {}
    await sleep(500);
  }
  throw Error("Failed health check");
}
await ping(port);
if (web.exitCode !== null) throw Error("Port in use");
let lastActivity = 0;
const server = createServer((req, res) => {
  if (req.url === "/api/actions" && req.method === "POST")
    lastActivity = Date.now();
  const upstream = request(
    {
      host,
      port,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, connection: "close" },
    },
    (r) => {
      res.writeHead(r.statusCode!, r.headers);
      r.pipe(res);
    },
  );
  upstream.on("error", () => {
    res.statusCode = 502;
    res.end();
  });
  req.pipe(upstream);
});
server.listen(3415, process.env.CONTAINER === "1" ? "0.0.0.0" : host);
function stop() {
  web.kill();
  candidate?.kill();
  server.close();
  process.exit(0);
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
if (preview() && process.env.PREVIEW_KEY) {
  await writeFile(
    ".local/open.html",
    '<meta name="referrer" content="no-referrer"><a href="' +
      origin() +
      "/#key=" +
      encodeURIComponent(process.env.PREVIEW_KEY) +
      '">Open Fieldwork locally</a>',
    { mode: 0o600 },
  );
  console.log("Local login link in .local/open.html");
}
const run = (args: string[], cwd: string) =>
  new Promise<void>((ok, fail) => {
    const child = spawn(process.execPath, args, {
      cwd,
      stdio: "inherit",
      timeout: 210000,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    });
    child.on("error", fail);
    child.on("exit", (code) =>
      code === 0 ? ok() : fail(Error("Build failed")),
    );
  });
function authorised(s: State, i: Suggestion) {
  const m = s.members.find((x) => x.email === i.by);
  return !!m && deployer(m);
}
async function tick() {
  if (sharedWorkspace()) return;
  const item = await db((s) => {
    s.runner = Date.now();
    const x = s.chat?.find((i) =>
      ["Queued", "Deploy requested", "Rollback requested"].includes(i.status),
    );
    if (!x) return;
    if (!authorised(s, x)) {
      x.status = "Cancelled";
      return;
    }
    const copy = { ...x };
    x.status = x.status === "Queued" ? "Preparing" : "Building";
    return copy;
  });
  if (!item) return;
  const id = item.id;
  try {
    const before = await config(),
      base = JSON.stringify(before);
    if (item.status === "Queued") {
      const after = await propose(before, item.text);
      await db((s) => {
        const i = s.chat!.find((x) => x.id === id)!;
        check(authorised(s, i));
        Object.assign(i, {
          base,
          previous: JSON.stringify(after),
          patch: diff(before, after),
          status: "Review",
        });
      });
      return;
    }
    const rollback = item.status === "Rollback requested";
    const after = preference.parse(
      JSON.parse((rollback ? item.base : item.previous)!),
    );
    check(
      base === (rollback ? item.previous : item.base) &&
        diff(rollback ? after : before, rollback ? before : after) ===
          item.patch,
    );
    const nextPort = port === 3416 ? 3417 : 3416;
    const dir = resolve(".local/build-" + nextPort);
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    for (const file of [
      "src",
      "tests",
      "package.json",
      "next.config.mjs",
      "tsconfig.json",
      "extension",
    ])
      await cp(file, resolve(dir, file), { recursive: true });
    await symlink(resolve("node_modules"), resolve(dir, "node_modules"), "dir");
    const source = JSON.stringify(after, null, 2) + "\n";
    await writeFile(resolve(dir, path), source);
    await writeFile(resolve(dir, rules), generate(after));
    await run(["--import", "tsx", "--test", "tests/core.test.ts"], dir);
    await run([next, "build", "--webpack"], dir);
    candidate = start(nextPort, dir);
    await ping(nextPort);
    check(candidate.exitCode === null);
    await db(async (s) => {
      const i = s.chat!.find((x) => x.id === id)!;
      check(authorised(s, i) && JSON.stringify(await config()) === base);
      await writeFile(path + ".pending", source);
      await writeFile(rules + ".pending", generate(after));
      await rename(rules + ".pending", rules);
      try {
        await rename(path + ".pending", path);
      } catch (e) {
        await writeFile(rules, generate(before));
        throw e;
      }
      for (const other of s.chat!)
        if (other.status === "Live") other.status = "Superseded";
      i.status = rollback ? "Rolled back" : "Live";
      audit(s, item.by!, i.status + " · " + id);
    });
    const old = web;
    web = candidate;
    candidate = undefined;
    port = nextPort;
    old.kill();
  } catch (e) {
    candidate?.kill();
    candidate = undefined;
    await db((s) => {
      const i = s.chat!.find((x) => x.id === id)!;
      i.status = item.status === "Rollback requested" ? "Live" : "Failed";
      i.error =
        (e as Error).message === "unsupported"
          ? "No supported dashboard change detected. Request an accent, density, heading, sort, deadline or dashboard panel. Other changes need developer review."
          : "Unable to release. Check the build log, permissions or stale proposal.";
    });
  }
}
await db((s) => {
  for (const i of s.chat || [])
    if (["Preparing", "Building"].includes(i.status)) {
      i.status = "Failed";
      i.error = "Runner restarted. Review and retry.";
    }
});
while (true) {
  try {
    if (!sharedWorkspace() || Date.now() - lastActivity < 60000) await tick();
  } catch (e) {
    console.error((e as Error).message);
  }
  await sleep(3000);
}
