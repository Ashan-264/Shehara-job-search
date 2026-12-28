import "dotenv/config";
import { PgBoss } from "pg-boss";
import { db } from "./lib/db";
import { today, same, draft, type Vacancy, type EventItem } from "./lib/model";
import {
  planningBoard,
  page,
  parseEvents,
  jobLinks,
  board,
  parseJob,
  search,
  resetRules,
  publicURL,
} from "./lib/discovery";
import { refine, quota } from "./lib/ai";
import { searchGoogleJobs } from "./lib/job-search";
const boss = new PgBoss(process.env.DATABASE_URL!);
boss.on("error", (e) => console.error(e.message));
const queue = "fieldwork-scan";
async function scan() {
  resetRules();
  const start = await db((s) => {
    s.scanRequested = false;
    return s;
  });
  const events: EventItem[] = [],
    vacancies: Vacancy[] = [],
    links = new Set<string>();
  const stats = new Map<string, number>();
  const count = (name: string, n = 1) =>
    stats.set(name, (stats.get(name) || 0) + n);
  let failed = 0,
    skipped = 0,
    added = 0;
  async function attempt(source: string, fn: () => Promise<void | false>) {
    try {
      if ((await fn()) !== false) count(source + " OK");
    } catch (error) {
      if (
        error instanceof Error &&
        /^(Cannot verify site policy|Publisher restricts access|Page unavailable|Page too large|Long crawl delay|Too many redirects)$/.test(
          error.message,
        )
      ) {
        count(error.message);
        skipped++;
      } else {
        count(source + " failed");
        failed++;
      }
    }
  }
  await attempt("PIA events", async () => {
    events.push(
      ...parseEvents(
        await page(
          "https://www.planning.org.au/pia/shared_content/events/event-listing.aspx?category=netw",
        ),
      ),
    );
  });
  for (const org of [
    "AECOM",
    "AECOM2",
    "Ramboll3",
    "EgisGroup",
    "TurnerTownsend",
  ])
    await attempt(org, async () => {
      const listings = await planningBoard(org);
      count("Employer API planning listings", listings.length);
      vacancies.push(...listings);
    });
  for (const url of [
    "https://planningjobs.com.au/jobs?keyword=planner",
    "https://planningjobs.com.au/jobs?keyword=planning",
    ...start.watch.map((x) => x.url).filter(Boolean),
  ])
    await attempt("Job boards", async () => {
      if (
        /^https:\/\/(api\.lever\.co|api\.ashbyhq\.com|boards-api\.greenhouse\.io)\//.test(
          url,
        )
      )
        vacancies.push(...(await board(url)));
      else jobLinks(await page(url), url).forEach((x) => links.add(x));
    });
  if (process.env.SERPAPI_KEY) {
    await attempt("Google Jobs", async () => {
      const jobs = await searchGoogleJobs();
      if (!jobs) {
        count("Google Jobs daily or monthly limit reached");
        return false;
      }
      count("Google Jobs planning listings", jobs.length);
      vacancies.push(...jobs);
    });
  }
  if (process.env.BRAVE_KEY) {
    const items = [
      "graduate town planner",
      "statutory planner",
      "strategic planner",
      "planning officer",
      "urban planner",
      "development assessment planner",
    ];
    const slot = Math.floor(Date.now() / 3600000);
    for (let i = 0; i < 4; i++) {
      if (!(await quota("search", 25))) {
        count("Search quota reached");
        break;
      }
      await attempt("Brave queries", async () => {
        const term =
          i === 3 && start.watch.length
            ? start.watch[slot % start.watch.length].name + " town planning"
            : items[(slot + i) % items.length];
        const query = i === 3 ? term : '"' + term + '"';
        for (const url of await search(
          query +
            ' "visa sponsorship" Australia jobs NOT site:seek.com.au NOT site:indeed.com NOT site:linkedin.com',
        )) {
          count("Brave links");
          try {
            links.add(publicURL(url).href);
          } catch {
            count("Excluded links");
          }
        }
        await new Promise((r) => setTimeout(r, 1100));
      });
    }
  }
  for (const url of [...links].slice(0, 48))
    await attempt("Posting pages", async () => {
      const job = parseJob(await page(url), url);
      if (job.company) vacancies.push(job);
      else count("No employer identified");
    });
  for (const v of vacancies) {
    try {
      if (start.jobs.some((j) => same(v, j))) {
        count("Duplicate");
        continue;
      }
      const j = draft(v, start.profile);
      if (start.profile.ai && process.env.CF_TOKEN)
        await attempt("AI", async () => {
          await refine(j);
        });
      await db((s) => {
        if (!s.jobs.some((x) => same(v, x))) {
          s.jobs.unshift(j);
          added++;
        }
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      if (
        [
          "Outside town planning",
          "Confirm the Australian location and state",
          "Missing, conflicting or unclear sponsorship offer",
          "Applications have closed",
        ].includes(reason)
      )
        count(reason);
      else {
        failed++;
        count("Draft failed");
      }
    }
  }
  if (process.argv.includes("--once")) console.log(Object.fromEntries(stats));
  await db((s) => {
    for (const event of events)
      if (!s.events.some((e) => e.url === event.url)) s.events.push(event);
    s.lastScan = new Date().toISOString();
    s.scanStats = Object.fromEntries(stats);
    s.runs = [
      s.lastScan +
        " • " +
        vacancies.length +
        " vacancies parsed • " +
        added +
        " new matches • " +
        events.length +
        " events • " +
        skipped +
        " pages skipped • " +
        failed +
        " source or AI errors",
      ...s.runs,
    ].slice(0, 40);
  });
}
if (process.argv.includes("--once")) {
  await scan();
  console.log(await db((s) => s.runs[0], false, true));
  process.exit(0);
}
await boss.start();
await boss.createQueue(queue, {
  policy: "singleton",
  expireInSeconds: 1600,
  retryLimit: 1,
});
await boss.work(queue, { pollingIntervalSeconds: 4 }, scan);
await boss.schedule(
  queue,
  "0 6,9,12,15,18,20 * * *",
  {},
  { tz: "Australia/Melbourne" },
);
async function tick() {
  const need = await db((s) => {
    s.heartbeat = Date.now();
    return (
      s.scanRequested || !s.lastScan || today(new Date(s.lastScan)) !== today()
    );
  });
  if (need) await boss.send(queue, {});
}
await tick();
setInterval(
  () => tick().catch(() => console.error("Scheduler unavailable")),
  20000,
);
