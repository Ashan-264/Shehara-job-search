import { createHmac } from "node:crypto";

// The local worker only needs to know whether to wake GitHub Actions.
export const releaseTag = "queued-dashboard-release";
export function releaseSignalToken() {
  const key = process.env.WORKSPACE_KEY;
  if (!key) throw Error("Missing shared workspace key");
  return createHmac("sha256", key).update(releaseTag).digest("hex");
}
