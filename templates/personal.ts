import type { Profile } from "./model";
export const admin: string = "admin@example.org",
  owner: string = "candidate@example.org",
  reviewer: string = "reviewer@example.org";
export const candidate = "Alex Example",
  degree = "Sample planning qualification",
  home = "Melbourne VIC";
// Replace all four fictional examples before using the app for real applications.
export const projects = [
  "Walkability study",
  "Housing research",
  "Strategy report",
  "Design documentation",
].map((name, i) => ({
  name,
  date: "Sample coursework",
  text: [
    "I mapped pedestrian barriers in a sample precinct and proposed changes to crossing points. I drew a map of the priority areas and compared options for improving access near public transport stops.",
    "I compared local housing strategies and grouped the key constraints by theme. I documented the research questions, explained limitations in the available data and summarised the main findings for discussion.",
    "I prepared a short report comparing alternatives and explaining the preferred approach.",
    "I produced schematic drawings and checked relevant planning controls.",
  ][i],
}));
export function resume(track: string, p: Profile) {
  return [
    candidate,
    home,
    owner,
    p.phone,
    p.linkedin,
    "",
    "PROFILE",
    track + " planning graduate",
    "",
    "EDUCATION",
    degree,
    "",
    "PROJECTS",
    ...projects.map((x) => x.name + "\n" + x.text),
    p.notes,
  ]
    .filter(Boolean)
    .join("\n");
}
