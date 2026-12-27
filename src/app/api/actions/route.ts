import { ZodError } from "zod";
import {
  db,
  check,
  Problem,
  snapshot,
  preview,
  requireMember,
  audit,
  live,
  type Identity,
} from "../../../lib/db";
import { session, checkPost, outlook } from "../../../lib/auth";
import {
  command,
  change,
  save,
  validateSend,
  type Cmd,
} from "../../../lib/actions";
import { attachments, canEdit, owner, today } from "../../../lib/model";
import { file } from "../../../lib/files";
import { page, parseJob, research } from "../../../lib/discovery";
import { refine } from "../../../lib/ai";
async function send(c: Cmd, u: Identity) {
  check(!preview() && !c.practice && c.value === true);
  const before = await db(
    (s) => {
      const m = requireMember(s, u),
        j = s.jobs.find((x) => x.id === c.id);
      check(j && j.revision === c.rev && j.docs.to && live(s) && s.token);
      validateSend(s, j, m);
      return { j, token: s.token };
    },
    false,
    true,
  );
  const auth = await outlook(before.token);
  const d = before.j.docs;
  const files = await Promise.all(
    attachments(d).map(async (k) => ({
      "@odata.type": "#microsoft.graph.fileAttachment",
      name: k + ".pdf",
      contentType: "application/pdf",
      contentBytes: (await file(d[k as keyof typeof d] as string)).toString(
        "base64",
      ),
    })),
  );
  await db((s) => {
    const m = requireMember(s, u),
      j = s.jobs.find((x) => x.id === c.id);
    check(j && j.revision === c.rev && live(s) && s.token === before.token);
    validateSend(s, j, m);
    s.token = auth.refresh;
    j.stage = "Sending";
    j.sent = today();
    audit(s, u.email, "Sending " + j.id);
  });
  let accepted = false;
  try {
    const r = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + auth.bearer,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          subject: "Application · " + before.j.title,
          body: { contentType: "Text", content: d.email },
          toRecipients: [{ emailAddress: { address: d.to } }],
          attachments: files,
        },
        saveToSentItems: true,
      }),
      signal: AbortSignal.timeout(25000),
    });
    accepted = r.status === 202;
  } finally {
    await db((s) => {
      const j = s.jobs.find((x) => x.id === c.id)!;
      j.stage = accepted ? "Accepted" : "Check receipt";
      audit(s, u.email, j.stage + " · " + j.id);
    });
  }
}
export async function POST(req: Request) {
  try {
    checkPost(req);
    const u = await session();
    check(u, "Sign in again");
    const raw = await req.text();
    check(raw.length <= 150000);
    const c = command.parse(JSON.parse(raw));
    check(!c.practice || preview());
    const read = () =>
      db((s) => snapshot(s, requireMember(s, u), c.practice), c.practice, true);
    if (c.op === "send") await send(c, u);
    else if (["extract", "research", "refine"].includes(c.op)) {
      const s = await read();
      check(canEdit(s.me) && !c.practice);
      if (c.op === "extract") {
        const url = String(c.value);
        return Response.json({ vacancy: parseJob(await page(url), url) });
      }
      const j = s.jobs.find((x) => x.id === c.id);
      check(j && j.stage === "Draft" && j.revision === c.rev);
      if (c.op === "research") {
        j.source = String(c.value);
        j.research = await research(j.source);
      } else {
        check(s.profile.ai);
        await refine(j);
      }
      await db((data) => {
        check(canEdit(requireMember(data, u)));
        const current = data.jobs.find((x) => x.id === j.id);
        check(current?.stage === "Draft" && current.revision === c.rev);
        if (c.op === "research") {
          current.research = j.research;
          current.source = j.source;
          current.revision++;
        } else {
          save(current, j.docs);
          current.review = j.review;
          current.generated = true;
        }
      });
    } else if (c.op !== "read")
      await db((s) => change(s, requireMember(s, u), c), c.practice);
    return Response.json(await read(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof Problem
            ? e.message
            : e instanceof ZodError
              ? e.issues[0].path.join(" ") + " · " + e.issues[0].message
              : "Unable to complete this action. Check the source or integration.",
      },
      { status: 400 },
    );
  }
}
