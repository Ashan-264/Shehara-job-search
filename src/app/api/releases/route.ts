import { createRemoteJWKSet, jwtVerify } from "jose";
import { timingSafeEqual } from "node:crypto";
import { revalidateTag, unstable_cache } from "next/cache";
import { releaseSignalToken, releaseTag } from "../../../lib/release-signal";
import { db, check } from "../../../lib/db";
import { workerMessage, advance } from "../../../lib/releases";

const issuer = "https://token.actions.githubusercontent.com";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"));

// Cache the idle queue so the local worker's checks let shared Postgres sleep.
const queuedId = unstable_cache(
  () =>
    db(
      (s) => s.releases?.find((r) => r.status === "Queued")?.id ?? null,
      false,
      true,
    ),
  [releaseTag],
  { tags: [releaseTag], revalidate: 1800 },
);

export async function GET(req: Request) {
  if (process.env.VERCEL_ENV !== "production" || !process.env.WORKSPACE_KEY)
    return new Response(null, { status: 404 });
  const token = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + releaseSignalToken());
  if (token.length !== expected.length || !timingSafeEqual(token, expected))
    return new Response(null, { status: 403 });
  return Response.json(await queuedId(), {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(req: Request) {
  try {
    const repo =
      process.env.VERCEL_GIT_REPO_OWNER +
      "/" +
      process.env.VERCEL_GIT_REPO_SLUG;
    check(
      process.env.VERCEL_ENV === "production" && process.env.VERCEL_GIT_REPO_ID,
    );
    const { payload } = await jwtVerify(
      (req.headers.get("Authorization") || "").replace(/^Bearer /, ""),
      keys,
      {
        issuer,
        audience: "fieldwork-release",
        algorithms: ["RS256"],
        maxTokenAge: "5m",
      },
    );
    check(
      payload.repository_id === process.env.VERCEL_GIT_REPO_ID &&
        payload.workflow_ref ===
          repo + "/.github/workflows/release.yml@refs/heads/main" &&
        payload.ref === "refs/heads/main" &&
        ["schedule", "workflow_dispatch"].includes(
          String(payload.event_name),
        ) &&
        typeof payload.run_id === "string" &&
        typeof payload.sha === "string",
    );
    const msg = workerMessage.parse(await req.json());
    if (msg.op === "claim") {
      const pending = await db(
        (s) =>
          s.releases?.some((r) =>
            ["Queued", "Testing", "Deploying"].includes(r.status),
          ),
        false,
        true,
      );
      if (!pending) return Response.json(null);
    }
    const result = await db((s) =>
      advance(s, String(payload.run_id), String(payload.sha), msg),
    );
    if (msg.op === "claim") revalidateTag(releaseTag, { expire: 0 });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Release refused" }, { status: 403 });
  }
}
