import { session, adminKeyEnabled } from "../lib/auth";
import { db, requireMember, snapshot, preview } from "../lib/db";
import App from "./workspace";
import SignIn from "./signin";
export const dynamic = "force-dynamic";
export default async function Home() {
  const u = await session();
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
    if (data) return <App initial={data} />;
  }
  return (
    <SignIn
      local={preview()}
      adminKey={adminKeyEnabled()}
      google={!!(process.env.GOOGLE_ID && process.env.GOOGLE_SECRET)}
      microsoft={!!(process.env.MS_ID && process.env.MS_SECRET)}
    />
  );
}
