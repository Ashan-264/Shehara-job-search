import { cookies } from "next/headers";
import { createHash, timingSafeEqual } from "node:crypto";
import { open, origin, check, preview, seal, type Identity } from "./db";
function configured(hash?: string) {
  return (
    !preview() &&
    origin().startsWith("https://") &&
    /^[0-9a-f]{64}$/.test(hash || "")
  );
}
export function hostedKeyEnabled() {
  return (
    configured(process.env.HOSTED_ADMIN_HASH) ||
    configured(process.env.HOSTED_CANDIDATE_HASH)
  );
}
// The server alone maps a key to an account. Reject ambiguous configuration.
export function hostedKeyRole(pass: unknown) {
  if (typeof pass !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(pass))
    return null;
  const digest = createHash("sha256").update(pass).digest();
  const matches = (hash?: string) =>
    configured(hash) && timingSafeEqual(digest, Buffer.from(hash!, "hex"));
  const admin = matches(process.env.HOSTED_ADMIN_HASH);
  const candidate = matches(process.env.HOSTED_CANDIDATE_HASH);
  if (admin === candidate) return null;
  return admin ? "admin" : "candidate";
}
export const cookieOptions = () => ({
  secure: origin().startsWith("https://"),
  path: "/",
  httpOnly: true,
  sameSite: "lax" as const,
  maxAge: 43200,
});
export async function session() {
  const jar = await cookies();
  try {
    return open<Identity>(jar.get("fieldwork")!.value, "session");
  } catch {
    return null;
  }
}
export function checkPost(req: Request) {
  check(
    req.headers.get("origin") === origin() &&
      req.headers.get("content-type")?.startsWith("application/json"),
  );
}
export const tenant = "9188040d-6c67-4c5b-b112-36a304b66dad";
export function provider(name: string) {
  const g = name === "google";
  check(g || name === "microsoft");
  const key = g ? "GOOGLE" : "MS";
  return {
    google: g,
    client_id: process.env[key + "_ID"] || "",
    client_secret: process.env[key + "_SECRET"] || "",
    redirect_uri: origin() + "/api/auth/" + name,
    base: g
      ? "https://accounts.google.com/o/oauth2/v2/auth"
      : "https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize",
    token: g
      ? "https://oauth2.googleapis.com/token"
      : "https://login.microsoftonline.com/consumers/oauth2/v2.0/token",
  };
}
export async function tokenRequest(
  name: string,
  fields: Record<string, string>,
) {
  const { client_id, client_secret, token } = provider(name);
  const r = await fetch(token, {
    method: "POST",
    body: new URLSearchParams({ client_id, client_secret, ...fields }),
    signal: AbortSignal.timeout(12000),
  });
  check(r.ok, "Reconnect your account");
  return r.json();
}
export async function outlook(refresh: string) {
  check(!preview());
  const data = await tokenRequest("microsoft", {
    grant_type: "refresh_token",
    refresh_token: refresh,
  });
  return {
    bearer: data.access_token as string,
    refresh: (data.refresh_token as string) || refresh,
  };
}
export async function login(u: Identity) {
  (await cookies()).set("fieldwork", seal(u, "session"), cookieOptions());
}
