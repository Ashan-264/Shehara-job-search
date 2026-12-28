import { gunzipSync } from "node:zlib";
import * as local from "./personal";
import { tracks, type Profile } from "./shared";

// A server-only JSON export preserves the private résumé variants on Git builds.
// Profile data is never evaluated as source code.
export function candidateProfile() {
  if (!process.env.FIELDWORK_PROFILE) {
    if (process.env.VERCEL_ENV === "production" && process.env.WORKSPACE_KEY)
      throw Error("Hosted profile is missing");
    return local;
  }
  const data = JSON.parse(
    gunzipSync(Buffer.from(process.env.FIELDWORK_PROFILE, "base64")).toString(
      "utf8",
    ),
  ) as Omit<typeof local, "resume"> & { resumes: string[][] };
  if (
    !data.admin ||
    !data.owner ||
    !data.reviewer ||
    data.projects.length !== 4 ||
    data.resumes.length !== tracks.length ||
    data.resumes.some((row) => row.length !== 8)
  )
    throw Error("Invalid hosted profile");
  return {
    ...data,
    resume(track: string, p: Profile) {
      const mask =
        Number(!!p.phone) + 2 * Number(!!p.linkedin) + 4 * Number(!!p.notes);
      const source = data.resumes[tracks.indexOf(track)]?.[mask];
      if (!source) throw Error("Unknown résumé track");
      return source.replace(
        /\{\{(phone|linkedin|notes)\}\}/g,
        (_, k: "phone" | "linkedin" | "notes") => p[k],
      );
    },
  };
}
