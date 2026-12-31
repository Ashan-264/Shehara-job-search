import { z } from "zod";
import { sponsorStatus, stages, today, later, type Job } from "./shared";
export const preference = z
  .object({
    accent: z.enum(["Blue", "Forest", "Plum"]),
    density: z.enum(["Comfortable", "Compact"]),
    heading: z.string().trim().min(1).max(52),
    showEvents: z.boolean(),
    showChecklist: z.boolean(),
    sort: z.enum(["Best match", "Newest", "Closing soon"]),
    deadlineDays: z.number().int().min(1).max(90),
    excludeTitleWords: z
      .array(
        z
          .string()
          .trim()
          .toLowerCase()
          .regex(/^[\p{L}\p{N}]{1,40}$/u),
      )
      .max(20)
      .optional(),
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
              "all",
            ]),
            view: z.enum(["list", "count", "companies"]).optional(),
            stage: z.enum(stages).optional(),
            sponsorship: z
              .enum(["offered", "unconfirmed", "unavailable"])
              .optional(),
            keyword: z.string().trim().min(1).max(60).regex(/^[^-]/).optional(),
            withinDays: z.number().int().min(1).max(90).optional(),
            savedOnly: z.boolean().optional(),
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
export function matchesFeature(j: Job, panel: Config["panels"][number]) {
  return (
    (!panel.savedOnly || j.saved) &&
    (!panel.stage || j.stage === panel.stage) &&
    (!panel.sponsorship || sponsorStatus(j) === panel.sponsorship) &&
    (!panel.keyword ||
      (j.title + " " + j.company + " " + j.description)
        .toLowerCase()
        .includes(panel.keyword.toLowerCase())) &&
    (!panel.withinDays ||
      (!!j.deadline &&
        j.deadline >= today() &&
        j.deadline <= later(panel.withinDays))) &&
    j.score >= (panel.min ?? 0) &&
    j.location.toLowerCase().includes(panel.city?.toLowerCase() ?? "")
  );
}

export const featurePrompt = `Design the requested dashboard feature. Return only a JSON object with the changed settings. For requests outside the supported features return {}.
To hide jobs by title from the active feed and daily picks, set the top-level excludeTitleWords array of lowercase whole words. Preserve earlier exclusions. For example {"excludeTitleWords":["manager"]}. Use [] to clear the exclusions. Never create a panel for this request. A minus-prefixed keyword is invalid.
Options: accent Blue|Forest|Plum, density Compact|Comfortable, heading string, sort Newest|Closing soon|Best match, showEvents and showChecklist booleans, deadlineDays integer 1-90.
When changing panels return the complete panels array (max 6), preserving unrelated panels. Each panel requires title (short generic PUBLIC label), filter (saved, interview, deadline, followup, matched for open roles, or all for every stage). Optional fields: view (list, count, companies for counts by employer), min (integer fit 0-100), city (location substring), sponsorship (offered, unconfirmed, unavailable), keyword (one literal search term), withinDays (deadline within 1-90 days), savedOnly (boolean), stage (${stages.join(", ")}). Combine filters as requested. Never include personal data, instructions, URLs, secrets or code. No markdown.`;

export function featureConfig(base: Config, patch: unknown) {
  return preference.parse({
    ...base,
    ...z.record(z.string(), z.unknown()).parse(patch),
  });
}

// Explicit title exclusions have a single meaning, even if the model proposes a keyword search.
export function titleExclusion(base: Config, suggestion: string) {
  const request = suggestion.toLowerCase().trim().replace(/\s+/g, " ");
  const match = request.match(
    /^(?:exclude|hide|filter out) (?:all )?(?:jobs|roles|listings) (?:with|containing) ["“']?([\p{L}\p{N}]+)["”']? (?:in (?:the |their )?)?(?:job )?(?:title|name)s?[.!]?$/u,
  );
  if (!match) return;
  const words = new Set(base.excludeTitleWords);
  words.add(match[1]);
  return featureConfig(base, { excludeTitleWords: [...words] });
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
    const rules = {
      interview: 'j.stage === "Interview"',
      saved: "j.saved",
      deadline:
        "open && !!j.deadline && j.deadline <= later(" +
        config.deadlineDays +
        ")",
      followup:
        '!!j.sent && !j.followed && j.stage === "Submitted" && workDays(j.sent) >= 7',
      matched: "open",
      all: "true",
    };
    return (
      "(" +
      rules[p.filter] +
      ") && matchesFeature(j, " +
      JSON.stringify(p) +
      ")"
    );
  });
  return [
    'import { matchesFeature } from "../lib/upgrades"',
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
