import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cookieOptions, session } from "../../../../lib/auth";
import {
  audit,
  check,
  db,
  open,
  origin,
  preview,
  requireMember,
  seal,
  undoApprovals,
} from "../../../../lib/db";
import { owner } from "../../../../lib/model";
import { authorizationUrl, exchangeGrant } from "../../../../lib/nylas";

type Intent = { state: string; sessionExpires: number; expires: number };
const cookie = "fieldwork-nylas";

export async function GET(
  req: Request,
  context: { params: Promise<{ step: string }> },
) {
  const jar = await cookies();
  try {
    const { step } = await context.params;
    const u = await session();
    check(
      !preview() &&
        u &&
        u.email === owner &&
        (step === "start" || step === "callback"),
    );
    await db(
      (s) => check(requireMember(s, u).email === owner && !s.nylas && !s.token),
      false,
      true,
    );
    if (step === "start") {
      const intent: Intent = {
        state: randomBytes(32).toString("base64url"),
        sessionExpires: u.expires,
        expires: Date.now() + 600000,
      };
      const url = authorizationUrl(intent.state);
      jar.set(cookie, seal(intent, cookie), {
        ...cookieOptions(),
        maxAge: 600,
      });
      return Response.redirect(url, 303);
    }
    const query = new URL(req.url).searchParams;
    const intent = open<Intent>(jar.get(cookie)!.value, cookie);
    jar.delete(cookie);
    const code = query.get("code");
    check(
      !query.has("error") &&
        code &&
        query.get("state") === intent.state &&
        intent.expires > Date.now() &&
        intent.sessionExpires === u.expires,
    );
    const connection = await exchangeGrant(code);
    await db((s) => {
      check(requireMember(s, u).email === owner && !s.nylas && !s.token);
      s.nylas = connection;
      undoApprovals(s);
      audit(s, owner, "Connected Outlook through Nylas");
    });
    return Response.redirect(origin() + "/?mail=connected", 303);
  } catch {
    return Response.redirect(origin() + "/?mail=failed", 303);
  }
}
