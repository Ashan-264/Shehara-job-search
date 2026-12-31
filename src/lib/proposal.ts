import { compile, preference, type Config } from "./upgrades";
import { completion } from "./ai";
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
