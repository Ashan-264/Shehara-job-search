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
} from "./lib/discovery";
import { refine, quota } from "./lib/ai";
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
  let failed = 0,
    added = 0;
  async function attempt(fn: () => Promise<void>) {
    try {
      await fn();
    } catch {
      failed++;
    }
  }
  await attempt(async () => {
    events.push(
      ...parseEvents(
        await page(
          "https://www.planning.org.au/pia/shared_content/events/event-listing.aspx?category=netw",
        ),
      ),
    );
  });
  for (const org of ["AECOM", "EgisGroup", "TurnerTownsend"])
    await attempt(async () => {
      vacancies.push(...(await planningBoard(org)));
    });
  for (const url of [
    "https://planningjobs.com.au/jobs?keyword=planner",
    "https://planningjobs.com.au/jobs?keyword=planning",
    ...start.watch.map((x) => x.url).filter(Boolean),
  ])
    await attempt(async () => {
      if (
        /^https:\/\/(api\.lever\.co|api\.ashbyhq\.com|boards-api\.greenhouse\.io)\//.test(
          url,
        )
      )
        vacancies.push(...(await board(url)));
      else jobLinks(await page(url), url).forEach((x) => links.add(x));
    });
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
    for (let i = 0; i < 4; i++)
      await attempt(async () => {
        if (!(await quota("search", 25))) return;
        const term =
          i === 3 && start.watch.length
            ? start.watch[slot % start.watch.length].name + " town planning"
            : items[(slot + i) % items.length];
        for (const url of await search(
          term + ' "visa sponsorship" Australia jobs',
        ))
          links.add(url);
        await new Promise((r) => setTimeout(r, 1100));
      });
  }
  for (const url of [...links].slice(0, 48))
    await attempt(async () => {
      const job = parseJob(await page(url), url);
      if (job.company) vacancies.push(job);
    });
  for (const v of vacancies) {
    try {
      if (start.jobs.some((j) => same(v, j))) continue;
      const j = draft(v, start.profile);
      if (start.profile.ai && process.env.CF_TOKEN)
        await attempt(async () => {
          await refine(j);
        });
      await db((s) => {
        if (!s.jobs.some((x) => same(v, x))) {
          s.jobs.unshift(j);
          added++;
        }
      });
    } catch {}
  }
  await db((s) => {
    for (const event of events)
      if (!s.events.some((e) => e.url === event.url)) s.events.push(event);
    s.lastScan = new Date().toISOString();
    s.runs = [
      s.lastScan +
        " • " +
        vacancies.length +
        " vacancies parsed • " +
        added +
        " new matches • " +
        events.length +
        " events • " +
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
