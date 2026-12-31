import "dotenv/config";
import { PgBoss } from "pg-boss";
import { db, sharedWorkspace } from "./lib/db";
import { watchReleases } from "./lib/release-watcher";
import {
  today,
  later,
  same,
  draft,
  rankJobs,
  dailyTarget,
  dailyPicks,
  type Vacancy,
  type EventItem,
} from "./lib/model";
import {
  planningBoard,
  page,
  parseEvents,
  victoriaEvents,
  councilLinks,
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
  braveLimit,
  braveQueries,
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
      } else if (!dryRun) {
        s.scanRequested = false;
        s.scanStarted = Date.now();
      }
      return s;
    },
    false,
    dryRun,
  );
  if (!start) return;
  const claim = morning ? start.discovery!.claimedAt : undefined;
  const prepared: typeof start.jobs = [];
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
  for (const [source, url] of [
    ["VPELA", "https://vpela.org.au/"],
    ["UDIA", "https://udiavic.com.au/events/"],
  ] as const)
    await attempt(source + " events", async () => {
      const upcoming = victoriaEvents(await page(url), source);
      count(source + " Melbourne events", upcoming.length);
      events.push(...upcoming);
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
  const directoryLinks = new Set<string>();
  for (const url of [
    "https://www.careersatcouncil.com.au/jobs/?query=planner",
    "https://www.careersatcouncil.com.au/jobs/?category=17&query=&state_2=&type=",
    "https://www.careersatcouncil.com.au/jobs/page/2/?category=17&query&state_2&type",
    "https://www.lgcareers.com.au/planning-jobs",
    "https://www.councilcareers.com.au/planning-jobs",
    "https://www.randstad.com.au/jobs/q-town-planner/",
  ])
    await attempt("Planning directories", async () => {
      for (const link of councilLinks(await page(url), url))
        directoryLinks.add(link);
    });
  await attempt("Consultancy listings", async () => {
    const url = "https://contriveconsultants.com.au/careers/";
    const job = parseJob(await page(url), url);
    if (job.company) vacancies.push(job);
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
    for (let i = 0; i < braveQueries; i++) {
      if (!(await quota("search", braveLimit(start.discovery, morning)))) {
        count("Brave budget reserved or exhausted");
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
            (i < 2 ? ' "visa sponsorship"' : " careers apply") +
            " Australia jobs NOT site:seek.com.au NOT site:indeed.com NOT site:linkedin.com",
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
  count("Planning directory links", directoryLinks.size);
  const candidates = new Set(
    [...directoryLinks].slice(0, 48).concat([...links].slice(0, 48)),
  );
  for (const url of candidates)
    await attempt("Posting pages", async () => {
      const job = parseJob(await page(url), url);
      if (
        job.company &&
        job.description.trim().length >= 100 &&
        (job.deadline || !job.posted || job.posted >= later(-30))
      )
        vacancies.push(job);
      else if (job.company) count("Stale or incomplete listing");
      else count("No employer identified");
    });
  for (const v of vacancies) {
    try {
      if (
        start.jobs.some((j) => same(v, j)) ||
        prepared.some((j) => same(v, j))
      ) {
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
      prepared.push(j);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      if (
        [
          "Outside town planning",
          "Confirm the Australian location and state",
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
    if (process.argv.includes("--preview-links")) {
      const unique = [...new Map(events.map((e) => [e.url, e])).values()];
      console.log(
        JSON.stringify(
          {
            jobs: start.jobs
              .slice(0, added)
              .sort(rankJobs)
              .slice(0, dailyTarget)
              .map(
                ({
                  title,
                  company,
                  location,
                  deadline,
                  url,
                  sponsorStatus,
                }) => ({
                  title,
                  company,
                  location,
                  deadline,
                  url,
                  sponsorStatus,
                }),
              ),
            events: unique
              .sort((a, b) => a.date.localeCompare(b.date))
              .slice(0, 20)
              .map(({ title, date, place, url }) => ({
                title,
                date,
                place,
                url,
                existing: start.events.some((e) => e.url === url),
              })),
          },
          null,
          2,
        ),
      );
    }
    console.log({
      dryRun,
      parsed: vacancies.length,
      draftPreviews: added,
      dailyPicks: dailyPicks(start.jobs).picks.length,
      events: events.length,
      skipped,
      failed,
    });
    if (stats.has("SerpApi failed")) process.exitCode = 1;
    return;
  }
  await db((s) => {
    // Merge once under the workspace lock. Recheck imports made during discovery.
    for (const job of prepared) {
      if (s.jobs.some((j) => same(job, j))) continue;
      const current =
        JSON.stringify(s.profile) === JSON.stringify(start.profile)
          ? job
          : draft(job, s.profile);
      s.jobs.unshift(current);
      added++;
    }
    for (const event of events)
      if (!s.events.some((e) => e.url === event.url)) s.events.push(event);
    if (claim !== undefined && s.discovery) {
      finishMorning(s.discovery, claim);
      // A queued manual request is fulfilled by the same full scan.
      s.scanRequested = false;
    }
    delete s.scanStarted;
    const { fresh, picks } = dailyPicks(s.jobs);
    count("New open jobs today", fresh.length);
    count(
      "Earlier openings in daily picks",
      picks.filter((j) => j.found !== today()).length,
    );
    count(
      "Shortfall against new job target",
      Math.max(0, dailyTarget - fresh.length),
    );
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
if (sharedWorkspace() && process.env.RELEASE_DISPATCH === "1")
  void watchReleases();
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
