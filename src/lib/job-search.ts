import { z } from "zod";
import { db } from "./db";
import { publicURL } from "./discovery";
import { relevant, today, type State, type Vacancy } from "./model";

import { campaignQueries, dailyQueries, hasEnded } from "./scan-schedule";

const terms = [
  '"town planner" "visa sponsorship" Australia jobs',
  '"statutory planner" "sponsorship" jobs Australia',
  '"urban planner" "visa sponsorship" Australia careers',
  '"development assessment planner" Australia council applications close',
  '"planning officer" "town planning" careers Australia council',
  '"strategic planner" "town planning" Australia careers apply',
  'intitle:"town planner" graduate OR junior Australia jobs apply',
  '"graduate planner" "town planning" jobs Australia consultancy',
];

// Manual and dry runs cannot borrow the remaining morning allowance.
export function reserveJobSearch(s: State, claim?: number, now = new Date()) {
  const plan = s.discovery;
  const recent = (s.jobSearches ?? []).filter(
    (t) => t > now.getTime() - 31 * 86400000,
  );
  if (recent.length >= 250) return null;
  const reserved =
    plan && hasEnded(plan, now) ? 0 : campaignQueries - (plan?.used ?? 0);
  let index = 0;
  if (claim !== undefined) {
    if (
      !plan ||
      plan.claimedAt !== claim ||
      plan.day !== today(now) ||
      reserved <= 0 ||
      plan.dayUsed >= dailyQueries
    )
      return null;
    index = plan.dayUsed++;
    plan.used++;
  } else if (recent.length + reserved >= 250) return null;
  s.jobSearches = [...recent, now.getTime()];
  return terms[index];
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

// The dedicated Google Jobs engine rejects gl=au. Use Australian Google
// Search and inspect actual postings, never sponsorship text from snippets.
export function searchResults(raw: unknown) {
  const data = z
    .object({
      error: z.string().optional(),
      organic_results: z.array(z.unknown()).optional(),
      jobs_results: z.unknown().optional(),
    })
    .parse(raw);
  if (
    data.error &&
    /hasn't returned any results|no results found/i.test(data.error)
  )
    return { links: [], vacancies: [] };
  if (data.error || (!data.organic_results && !data.jobs_results))
    throw Error("Job search unavailable");
  const links = new Set<string>();
  for (const row of data.organic_results ?? []) {
    const result = z.object({ link: z.string().max(1400) }).safeParse(row);
    if (!result.success) continue;
    try {
      const url = publicURL(result.data.link);
      if (
        /\.(pdf|docx?)$/i.test(url.pathname) ||
        /(^|\.)google\.com(\.au)?$/.test(url.hostname)
      )
        continue;
      url.hash = "";
      links.add(url.href);
    } catch {
      /* Restricted or invalid link */
    }
  }
  const listings = Array.isArray(data.jobs_results)
    ? data.jobs_results
    : (z.object({ jobs: z.array(z.unknown()) }).safeParse(data.jobs_results)
        .data?.jobs ?? []);
  return {
    links: [...links],
    vacancies: googleJobs({ jobs_results: listings }),
  };
}

export async function searchJobAds(claim?: number) {
  const key = process.env.SERPAPI_KEY;
  if (!key) return null;
  const term = await db((s) => reserveJobSearch(s, claim));
  if (!term) return null;
  const query = new URLSearchParams({
    engine: "google",
    google_domain: "google.com.au",
    gl: "au",
    hl: "en",
    location: "Australia",
    q:
      term +
      " -site:seek.com.au -site:indeed.com -site:linkedin.com -site:councildirect.com.au",
    api_key: key,
  });
  const r = await fetch("https://serpapi.com/search.json?" + query, {
    signal: AbortSignal.timeout(25000),
    redirect: "error",
    cache: "no-store",
  });
  if (!r.ok) throw Error("Job search unavailable");
  return searchResults(await r.json());
}
