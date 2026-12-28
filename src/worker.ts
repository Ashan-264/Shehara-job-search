import "dotenv/config";
import { PgBoss } from "pg-boss";
import { db, sharedWorkspace } from "./lib/db";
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
import { searchJobAds } from "./lib/job-search";
import {
  claimMorning,
  dailyQueries,
  finishMorning,
  hasEnded,
  morningCron,
  morningDue,
  newSchedule,
  timeZone,
} from "./lib/scan-schedule";
const boss = new PgBoss(process.env.DATABASE_URL!);
boss.on("error", (e) => console.error(e.message));
const queue = "fieldwork-scan";
const dryRun = process.argv.includes("--dry-run");
async function scan(morning = false) {
  resetRules();
  const start = await db(
    (s) => {
      if (morning) {
        if (!s.discovery || !claimMorning(s.discovery)) return null;
      } else if (!dryRun) s.scanRequested = false;
      return s;
    },
    false,
    dryRun,
  );
  if (!start) return;
  const claim = morning ? start.discovery!.claimedAt : undefined;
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
    const maximum = morning ? dailyQueries : 1;
    for (let i = 0; i < maximum; i++) {
      let more = true;
      await attempt("SerpApi", async () => {
        const result = await searchJobAds(claim);
        if (!result) {
          count("SerpApi budget reserved or exhausted");
          more = false;
          return false;
        }
        count("Google listing links", result.links.length);
        count("Structured Google listings", result.vacancies.length);
        vacancies.push(...result.vacancies);
        // Give each query space in the bounded page queue.
        result.links
          .slice(0, morning ? 4 : 10)
          .forEach((url) => links.add(url));
      });
      if (!more) break;
      if (i + 1 < maximum)
        await new Promise((resolve) => setTimeout(resolve, 1100));
    }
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
    const slot = morning
      ? Math.floor(Date.parse(today()) / 86400000)
      : Math.floor(Date.now() / 3600000);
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
      if (dryRun) {
        start.jobs.unshift(j);
        added++;
        continue;
      }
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
  if (dryRun || process.argv.includes("--once"))
    console.log(Object.fromEntries(stats));
  if (dryRun) {
    console.log({
      dryRun,
      parsed: vacancies.length,
      draftPreviews: added,
      events: events.length,
      skipped,
      failed,
    });
    if (stats.has("SerpApi failed")) process.exitCode = 1;
    return;
  }
  await db((s) => {
    for (const event of events)
      if (!s.events.some((e) => e.url === event.url)) s.events.push(event);
    if (claim !== undefined && s.discovery) finishMorning(s.discovery, claim);
    s.heartbeat = Date.now();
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
if (dryRun || process.argv.includes("--once")) {
  await scan();
  if (!dryRun) console.log(await db((s) => s.runs[0], false, true));
  process.exit(process.exitCode ?? 0);
}
await boss.start();
await boss.createQueue(queue, {
  policy: "singleton",
  expireInSeconds: 1600,
  retryLimit: 1,
});
const plan = await db((s) => (s.discovery ??= newSchedule()));
let scheduled = !hasEnded(plan);
if (scheduled)
  await boss.schedule(queue, morningCron, { morning: true }, { tz: timeZone });
else await boss.unschedule(queue);
await boss.work<{ morning?: boolean }>(
  queue,
  { pollingIntervalSeconds: 4 },
  async ([job]) => {
    if (job.data?.morning) await scan(true);
    else if (await db((s) => s.scanRequested, false, true)) await scan();
  },
);
// Keep pg-boss and its high frequency polling local. Allow hosted Postgres to
// sleep between scans. Cron still fires at 06:00 and a wake-up checks for a missed run.
let nextCheck = 0;
let cachedPlan = plan;
async function tick() {
  const now = Date.now();
  if (sharedWorkspace() && now < nextCheck && !morningDue(cachedPlan)) return;
  const status = await db((s) => {
    s.heartbeat = Date.now();
    s.searchProviders = {
      serp: !!process.env.SERPAPI_KEY,
      brave: !!process.env.BRAVE_KEY,
    };
    const current = s.discovery!;
    return {
      current,
      manual: s.scanRequested,
      due: morningDue(current),
      ended: hasEnded(current),
    };
  });
  cachedPlan = status.current;
  nextCheck = now + 30 * 60_000;
  if (scheduled && status.ended) {
    await boss.unschedule(queue);
    scheduled = false;
  }
  // Also catch up if the computer wakes after 06:00 on the same day.
  if (status.due) {
    await boss.send(queue, { morning: true });
    nextCheck = 0;
  } else if (status.manual) await boss.send(queue, {});
}
await tick();
setInterval(
  () => tick().catch(() => console.error("Scheduler unavailable")),
  20000,
);
