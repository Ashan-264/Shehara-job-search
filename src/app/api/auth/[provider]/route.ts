import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { admin, owner } from "../../../../lib/model";
import {
  check,
  db,
  seal,
  open,
  preview,
  origin,
  identity,
  audit,
  undoApprovals,
  requireMember,
} from "../../../../lib/db";
import {
  provider,
  hostedKeyRole,
  tokenRequest,
  cookieOptions,
  login,
  checkPost,
  session,
  tenant,
} from "../../../../lib/auth";
type Context = { params: Promise<{ provider: string }> };
const random = () => randomBytes(32).toString("base64url");
export async function GET(req: Request, c: Context) {
  const name = (await c.params).provider,
    jar = await cookies(),
    query = new URL(req.url).searchParams;
  try {
    const p = provider(name);
    check(!preview() && p.client_id && p.client_secret);
    const code = query.get("code");
    if (!code) {
      check(!query.has("error"));
      const mail = query.has("mail") && !p.google;
      if (mail) {
        const u = await session();
        check(u);
        await db(
          (s) =>
            check(requireMember(s, u).email === owner && !s.nylas && !s.token),
          false,
          true,
        );
      }
      const request = {
        name,
        state: random(),
        nonce: random(),
        verifier: random(),
        expires: Date.now() + 600000,
        mail,
      };
      jar.set("oauth", seal(request, "oauth"), {
        ...cookieOptions(),
        maxAge: 600,
      });
      const q = new URLSearchParams({
        response_type: "code",
        prompt: mail ? "consent" : "select_account",
        client_id: p.client_id,
        redirect_uri: p.redirect_uri,
        state: request.state,
        nonce: request.nonce,
        code_challenge_method: "S256",
        code_challenge: createHash("sha256")
          .update(request.verifier)
          .digest("base64url"),
        scope:
          "openid profile email" +
          (p.google ? "" : " User.Read") +
          (mail ? " Mail.Send offline_access" : ""),
      });
      return Response.redirect(p.base + "?" + q);
    }
    const r = open<{
      name: string;
      state: string;
      nonce: string;
      verifier: string;
      expires: number;
      mail: boolean;
    }>(jar.get("oauth")!.value, "oauth");
    jar.delete("oauth");
    check(
      r.state === query.get("state") &&
        r.name === name &&
        r.expires > Date.now(),
    );
    const t = await tokenRequest(name, {
      code,
      grant_type: "authorization_code",
      redirect_uri: p.redirect_uri,
      code_verifier: r.verifier,
    });
    const keys = createRemoteJWKSet(
      new URL(
        p.google
          ? "https://www.googleapis.com/oauth2/v3/certs"
          : "https://login.microsoftonline.com/consumers/discovery/v2.0/keys",
      ),
    );
    const { payload } = await jwtVerify(t.id_token, keys, {
      issuer: p.google
        ? ["accounts.google.com", "https://accounts.google.com"]
        : "https://login.microsoftonline.com/" + tenant + "/v2.0",
      audience: p.client_id,
      algorithms: ["RS256"],
    });
    check(payload.nonce === r.nonce && payload.sub);
    let email = "";
    if (p.google) {
      check(payload.email_verified === true);
      email = String(payload.email).toLowerCase();
      check(email.endsWith("@gmail.com") || payload.hd);
    } else {
      const me = await fetch(
        "https://graph.microsoft.com/v1.0/me?$select=id,mail,userPrincipalName",
        { headers: { Authorization: "Bearer " + t.access_token } },
      );
      check(me.ok);
      const profile = await me.json();
      email = String(profile.mail || profile.userPrincipalName).toLowerCase();
      check(/@(outlook|live|hotmail)\.[a-z.]+$/.test(email));
    }
    check((email !== admin || p.google) && (email !== owner || !p.google));
    const subject = name + ":" + payload.sub;
    const current = r.mail ? await session() : null;
    const u = await db((s) => {
      const m = s.members.find((m) => m.email === email);
      check(
        m?.active &&
          (!m.subject || m.subject === subject) &&
          !s.members.some((x) => x !== m && x.subject === subject),
      );
      m.subject = subject;
      if (r.mail) {
        check(
          current &&
            requireMember(s, current) === m &&
            email === owner &&
            !s.nylas &&
            !s.token &&
            t.refresh_token,
        );
        s.token = t.refresh_token;
        undoApprovals(s);
      }
      audit(s, email, r.mail ? "Outlook connected" : "Signed in");
      return identity(m);
    });
    await login(u);
    return Response.redirect(origin() + "/");
  } catch {
    return Response.redirect(origin() + "/?denied=1");
  }
}
export async function POST(req: Request, c: Context) {
  try {
    checkPost(req);
    const name = (await c.params).provider;
    if (name === "logout") {
      (await cookies()).delete("fieldwork");
      return Response.json({ ok: true });
    }
    check(new URL(origin()).host === req.headers.get("host"));
    const { pass } = await req.json();
    let account = admin;
    if (name === "key" || name === "admin") {
      const role = hostedKeyRole(pass);
      check(role && (name !== "admin" || role === "admin"));
      if (role === "candidate") account = owner;
    } else {
      const key = process.env.PREVIEW_KEY;
      check(
        name === "local" &&
          preview() &&
          key &&
          key.length >= 24 &&
          typeof pass === "string" &&
          Buffer.byteLength(pass) === Buffer.byteLength(key) &&
          timingSafeEqual(Buffer.from(key), Buffer.from(pass)),
      );
    }
    await login(
      await db((s) => {
        const member = s.members.find((m) => m.email === account);
        check(member?.active);
        if (name !== "local")
          audit(
            s,
            member.email,
            account === owner
              ? "Signed in using candidate key"
              : "Signed in using administrator key",
          );
        return identity(member);
      }),
    );
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Sign-in failed" }, { status: 403 });
  }
}
