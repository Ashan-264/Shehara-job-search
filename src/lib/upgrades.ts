import { z } from "zod";
import { completion } from "./ai";
export const preference = z
  .object({
    accent: z.enum(["Blue", "Forest", "Plum"]),
    density: z.enum(["Comfortable", "Compact"]),
    heading: z.string().trim().min(1).max(52),
    showEvents: z.boolean(),
    showChecklist: z.boolean(),
    sort: z.enum(["Best match", "Newest", "Closing soon"]),
    deadlineDays: z.number().int().min(1).max(90),
    panels: z
      .array(
        z
          .object({
            title: z.string().trim().min(1).max(45),
            filter: z.enum([
              "saved",
              "interview",
              "deadline",
              "followup",
              "matched",
            ]),
            city: z.string().max(50).optional(),
            min: z.number().int().min(0).max(100).optional(),
          })
          .strict(),
      )
      .max(6),
  })
  .strict();
export type Config = z.infer<typeof preference>;
export function compile(cfg: Config, text: string) {
  const v = structuredClone(cfg),
    t = text.toLowerCase();
  if (/\bblue\b/.test(t)) v.accent = "Blue";
  if (/\bplum|purple\b/.test(t)) v.accent = "Plum";
  if (/\bforest|green\b/.test(t)) v.accent = "Forest";
  if (/compact|dense/.test(t)) v.density = "Compact";
  if (/comfortable|spacious/.test(t)) v.density = "Comfortable";
  const title = text.match(/(?:title|heading)\s+(?:to\s+)?["“](.+)["”]/i);
  if (title) v.heading = title[1];
  const hide = /hide|remove|disable/.test(t);
  if (/event/.test(t)) v.showEvents = !hide;
  if (/checklist|setup/.test(t)) v.showChecklist = !hide;
  if (/sort|first|default/.test(t)) {
    if (/newest|recent/.test(t)) v.sort = "Newest";
    if (/deadline|clos/.test(t)) v.sort = "Closing soon";
    if (/fit|match/.test(t)) v.sort = "Best match";
  }
  const days = t.match(/(\d+)\s*days?/);
  if (days) v.deadlineDays = +days[1];
  for (const [r, filter, name] of [
    [/saved|bookmark/, "saved", "Saved roles"],
    [/interview/, "interview", "Interview pipeline"],
    [/clos|deadline/, "deadline", "Closing soon"],
    [/follow.up/, "followup", "Follow-ups"],
  ] as const) {
    if (!r.test(t) || !/panel|widget|show|add|remove/.test(t)) continue;
    v.panels = v.panels.filter((p) => p.filter !== filter);
    if (!hide) v.panels.push({ title: name, filter });
  }
  const city = t.match(
    /\b(melbourne|perth|brisbane|hobart|adelaide|darwin|canberra|sydney|geelong|ballarat|bendigo|newcastle|gold coast|victoria|queensland|tasmania|nsw|wa|sa|act|qld|vic|nt)\b/,
  )?.[1];
  const score = t.match(/(\d{1,3})\s*(?:%|percent)/);
  if ((city || score) && /role|job|match|panel|widget/.test(t)) {
    const min = Number(score?.[1] || 0);
    const place = city ? city.charAt(0).toUpperCase() + city.slice(1) : "";
    v.panels = v.panels.filter(
      (p) => p.filter !== "matched" || p.city !== city,
    );
    if (!hide)
      v.panels.push({
        filter: "matched",
        title:
          (place || "Strong") +
          " matches" +
          (min ? " · " + min + "%+" : "").toString(),
        city,
        min,
      });
  }
  return preference.parse(v);
}
export async function propose(base: Config, text: string) {
  let v = compile(base, text);
  if (
    JSON.stringify(v) === JSON.stringify(base) &&
    process.env.CF_UPGRADES === "1"
  ) {
    v = preference.parse(
      await completion(
        "Only change supported dashboard preferences based on a suggestion. Return the complete JSON object. Options: accent Blue Forest Plum, density Compact Comfortable, heading, sort Newest Closing soon Best match, boolean showEvents and showChecklist, integer deadlineDays, panels array of {title,filter} with filter saved interview deadline followup. Return unchanged for unsupported requests.",
        { base, text },
        true,
      ),
    );
  }
  if (JSON.stringify(base) === JSON.stringify(v)) throw Error("unsupported");
  return v;
}
export function diff(a: Config, b: Config) {
  return (
    generate(b) +
    "\nsrc/app/preferences.json\n" +
    (Object.keys(b) as (keyof Config)[])
      .filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
      .map(
        (k) =>
          "- " +
          k +
          " = " +
          JSON.stringify(a[k]) +
          "\n+ " +
          k +
          " = " +
          JSON.stringify(b[k]),
      )
      .join("\n")
  );
}

// Only literal data from a strict schema can enter the generated expressions.
export function generate(config: Config) {
  const conditions = config.panels.map((p) => {
    switch (p.filter) {
      case "interview":
        return 'j.stage === "Interview"';
      case "saved":
        return "j.saved";
      case "deadline":
        return (
          "open && !!j.deadline && j.deadline <= later(" +
          config.deadlineDays +
          ")"
        );
      case "followup":
        return '!!j.sent && !j.followed && j.stage === "Submitted" && workDays(j.sent) >= 7';
      case "matched":
        return (
          "open && j.score >= " +
          (p.min || 0) +
          " && j.location.toLowerCase().includes(" +
          JSON.stringify(p.city?.toLowerCase() || "") +
          ")"
        );
    }
  });
  return [
    "// Generated by Fieldwork. Changes are reviewed and tested before activation.",
    'import { type Job, today, later, workDays } from "../lib/shared"',
    "export function inPanel(j: Job, index: number): boolean {",
    '  const open = !j.sent && j.stage !== "Dismissed" && (!j.deadline || j.deadline >= today())',
    "  switch (index) {",
    ...conditions.map((rule, i) => "    case " + i + ": return " + rule),
    "    default: return false",
    "  }",
    "}",
    "",
  ].join("\n");
}
