import { productionOps, hostedRelease } from "../../../lib/releases";
import { revalidateTag } from "next/cache";
import { releaseTag } from "../../../lib/release-signal";
import { ZodError } from "zod";
import {
  db,
  check,
  Problem,
  snapshot,
  preview,
  requireMember,
  sharedWorkspace,
} from "../../../lib/db";
import { session, checkPost } from "../../../lib/auth";
import { command, change, save } from "../../../lib/actions";
import { admin, canEdit, owner } from "../../../lib/model";
import { send, disconnect } from "../../../lib/delivery";
import { checkNylasSetup } from "../../../lib/nylas";
import { page, parseJob, research } from "../../../lib/discovery";
import { refine } from "../../../lib/ai";
export async function POST(req: Request) {
  try {
    checkPost(req);
    const u = await session();
    check(u, "Sign in again");
    const raw = await req.text();
    check(raw.length <= 150000);
    const c = command.parse(JSON.parse(raw));
    check(
      (!sharedWorkspace() && process.env.VERCEL !== "1") ||
        !["implement", "deploy", "cancel", "rollback"].includes(c.op),
      "Vercel releases are managed through GitHub.",
    );
    check(!c.practice || preview());
    const read = () =>
      db((s) => snapshot(s, requireMember(s, u), c.practice), c.practice, true);
    if (productionOps.includes(c.op)) {
      await hostedRelease(u, c);
      if (c.op === "publishFeature" || c.op === "restoreFeature")
        revalidateTag(releaseTag, { expire: 0 });
    } else if (c.op === "send") await send(c, u);
    else if (c.op === "disconnect") await disconnect(c, u);
    else if (c.op === "checkNylas") {
      const s = await read();
      check(!c.practice && [admin, owner].includes(s.me.email));
      await checkNylasSetup();
    } else if (["extract", "research", "refine"].includes(c.op)) {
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
