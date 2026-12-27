import { db, check, requireMember, preview } from "../../../lib/db";
import { session } from "../../../lib/auth";
import { file } from "../../../lib/files";
import { resume, tracks, projects, type Docs } from "../../../lib/model";
export async function GET(req: Request) {
  try {
    const u = await session();
    check(u);
    const q = new URL(req.url).searchParams,
      practice = preview() && q.has("practice");
    const kind = q.get("kind") || "resume",
      word = q.has("docx");
    const text = await db(
      (s) => {
        requireMember(s, u);
        if (q.has("track"))
          return resume(tracks[Number(q.get("track"))] || tracks[0], s.profile);
        if (kind === "projects")
          return projects
            .map((x) => [x.name, x.date, x.text].join("\n"))
            .join("\n\n");
        const j = s.jobs.find((j) => j.id === q.get("id"));
        check(
          j &&
            ["letter", "resume", "criteria", "portfolio", "answers"].includes(
              kind,
            ),
        );
        return String(j.docs[kind as keyof Docs]);
      },
      practice,
      true,
    );
    return new Response(new Uint8Array(await file(text, word)), {
      headers: {
        "content-type": word
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          : "application/pdf",
        "content-disposition":
          'attachment; filename="application-' +
          kind.replace(/\W/g, "") +
          (word ? ".docx" : ".pdf") +
          '"',
        "cache-control": "private,no-store",
      },
    });
  } catch {
    return new Response("Unavailable", { status: 403 });
  }
}
