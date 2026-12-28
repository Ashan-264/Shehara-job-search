import { z } from "zod";
import { db } from "./db";
import { publicURL } from "./discovery";
import { relevant, today, type State, type Vacancy } from "./model";

const terms = [
  "town planner visa sponsorship Australia",
  "statutory planner Australia",
  "urban planner sponsorship Australia",
  "development assessment planner Australia",
  "town planning officer sponsorship Australia",
  "strategic planner town planning Australia",
];

// A manual scan uses the same allowance as the schedule. Reserve before the API call.
export function reserveJobSearch(s: State, now = Date.now()) {
  const day = today(new Date(now));
  const recent = (s.jobSearches ?? []).filter((t) => t > now - 31 * 86400000);
  const calls = recent.filter((t) => today(new Date(t)) === day).length;
  if (calls >= terms.length || recent.length >= 186) return null;
  s.jobSearches = [...recent, now];
  return terms[calls];
}

const result = z.object({
  title: z.string().trim().min(1).max(250),
  company_name: z.string().trim().min(1).max(250),
  location: z.string().trim().min(1).max(250),
  description: z.string().trim().min(15).max(30000),
  apply_options: z.array(z.object({ link: z.string() })).default([]),
});

export function googleJobs(raw: unknown): Vacancy[] {
  const jobs: Vacancy[] = [];
  const response = z
    .object({
      error: z.string().optional(),
      jobs_results: z.array(z.unknown()).optional(),
    })
    .parse(raw);
  if (
    response.error &&
    /hasn't returned any results|no results found/i.test(response.error)
  )
    return [];
  if (response.error || !response.jobs_results)
    throw Error("Job search unavailable");
  for (const entry of response.jobs_results) {
    const parsed = result.safeParse(entry);
    if (!parsed.success) continue;
    const j = parsed.data;
    if (
      !relevant(j.title) ||
      !/\b(Australia|VIC|QLD|WA|SA|TAS|NSW|ACT|NT|Victoria|Queensland|Tasmania|New South Wales|Northern Territory)\b/i.test(
        j.location,
      ) ||
      /\b(USA|United States|Canada|United Kingdom|New Zealand|South Africa)\b/i.test(
        j.location,
      )
    )
      continue;
    // Only use a listing with an actionable link. Do not scrape restricted job boards.
    const options = j.apply_options.flatMap(({ link }) => {
      try {
        const u = publicURL(link);
        if (
          u.href.length > 1400 ||
          /(^|\.)(google\.com(\.au)?|googleapis\.com)$/.test(u.hostname)
        )
          return [];
        return [u];
      } catch {
        return [];
      }
    });
    const employer = j.company_name.toLowerCase().replace(/[^a-z0-9]/g, "");
    const url =
      options.find(
        (u) =>
          employer.length >= 4 &&
          u.hostname.replace(/\./g, "").includes(employer),
      ) ?? options[0];
    if (!url) continue;
    jobs.push({
      title: j.title,
      company: j.company_name,
      location: j.location,
      description: j.description,
      url: url.href,
      salary: "",
      posted: "",
      deadline: "",
    });
  }
  return jobs;
}

export async function searchGoogleJobs() {
  const key = process.env.SERPAPI_KEY;
  if (!key) return null;
  const term = await db((s) => reserveJobSearch(s));
  if (!term) return null;
  const query = new URLSearchParams({
    engine: "google_jobs",
    google_domain: "google.com.au",
    gl: "au",
    hl: "en",
    location: "Australia",
    q: term,
    api_key: key,
  });
  const r = await fetch("https://serpapi.com/search.json?" + query, {
    signal: AbortSignal.timeout(20000),
    redirect: "error",
    cache: "no-store",
  });
  if (!r.ok) throw Error("Job search unavailable");
  return googleJobs(await r.json());
}
