import { createHash } from "node:crypto";
import { session, hostedKeyEnabled } from "../lib/auth";
import { db, requireMember, snapshot, preview } from "../lib/db";
import App from "./workspace";
import SignIn from "./signin";
export const dynamic = "force-dynamic";
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ signin?: string }>;
}) {
  const u = (await searchParams).signin === "1" ? null : await session();
  if (u) {
    const data = await db(
      (s) => {
        try {
          return snapshot(s, requireMember(s, u));
        } catch {
          return null;
        }
      },
      false,
      true,
    );
    if (data) {
      // Scope browser preferences to the signed-in member without storing their email.
      const memberKey = createHash("sha256")
        .update(data.me.email)
        .digest("hex");
      return <App initial={data} memberKey={memberKey} />;
    }
  }
  return (
    <SignIn
      local={preview()}
      hostedKey={hostedKeyEnabled()}
      google={!!(process.env.GOOGLE_ID && process.env.GOOGLE_SECRET)}
      microsoft={!!(process.env.MS_ID && process.env.MS_SECRET)}
    />
  );
}
