import { lookup } from "node:dns/promises";
import https from "node:https";
import ip from "ipaddr.js";
import robotsParser from "robots-parser";
import { load } from "cheerio";
import { today, relevant, type EventItem, type Vacancy } from "./model";
export function publicURL(raw: string) {
  const u = new URL(raw);
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    !u.hostname.includes(".") ||
    ip.isValid(u.hostname) ||
    /(^|\.)(localhost|local|internal|test|invalid|example|seek\.com\.au|linkedin\.com|indeed\.com|indeed\.com\.au|councildirect\.com\.au)\.?$/i.test(
      u.hostname,
    )
  )
    throw Error("Use an original public employer URL or paste the text");
  return u;
}
const robots = new Map<string, ReturnType<typeof robotsParser>>();
const last = new Map<string, number>();
const agent = "FieldworkCareers";
async function get(u: URL) {
  const { address } = await lookup(u.hostname, { family: 4 });
  if (ip.parse(address).range() !== "unicast")
    throw Error("Non-public address");
  return new Promise<{ status: number; body: string; location?: string }>(
    (resolve, reject) => {
      const req = https.get(
        {
          hostname: address,
          servername: u.hostname,
          path: u.pathname + u.search,
          signal: AbortSignal.timeout(9000),
          headers: {
            Host: u.hostname,
            "User-Agent": agent + "/1.0",
            Accept: "text/html,application/json,text/plain",
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          let n = 0;
          res.on("data", (b) => {
            if ((n += b.length) > 3000000) req.destroy(Error("Page too large"));
            else chunks.push(b);
          });
          res.on("error", reject);
          res.on("end", () =>
            resolve({
              status: res.statusCode || 0,
              body: Buffer.concat(chunks).toString(),
              location: res.headers.location,
            }),
          );
        },
      );
      req.on("error", reject);
    },
  );
}
export async function page(raw: string, hops = 0): Promise<string> {
  const u = publicURL(raw);
  if (hops > 3) throw Error("Too many redirects");
  if (!robots.has(u.origin)) {
    const robot = await get(new URL("/robots.txt", u));
    if (robot.status !== 200 && robot.status !== 404)
      throw Error("Cannot verify site policy");
    robots.set(
      u.origin,
      robotsParser(
        u.origin + "/robots.txt",
        robot.status === 200 ? robot.body : "",
      ),
    );
  }
  const rules = robots.get(u.origin)!;
  if (rules.isDisallowed(u.href, agent))
    throw Error("Publisher restricts access");
  const wait =
    (last.get(u.origin) || 0) +
    Math.max(1, rules.getCrawlDelay(agent) || 0) * 1000 -
    Date.now();
  if (wait > 10000) throw Error("Long crawl delay");
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last.set(u.origin, Date.now());
  const r = await get(u);
  if (r.status >= 300 && r.status < 400 && r.location)
    return page(new URL(r.location, u).href, hops + 1);
  if (r.status !== 200) throw Error("Page unavailable");
  return r.body;
}
const clean = (s: string) => s.replace(/\s+/g, " ").trim();
function content(html: string) {
  const $ = load(html);
  $(
    "script,style,aside,nav,footer,header,form,noscript,.related-jobs",
  ).remove();
  $("p,li,h1,h2,h3,br,div").append("\n");
  return ($("article").first().text() || $("main").text() || $("body").text())
    .split("\n")
    .map(clean)
    .filter(Boolean)
    .join("\n")
    .slice(0, 28000);
}
export function parseJob(html: string, url: string): Vacancy {
  const $ = load(html);
  let job: any;
  $('script[type="application/ld+json"]').each((_, e) => {
    try {
      const raw = $(e).text();
      let x;
      try {
        x = JSON.parse(raw);
      } catch {
        if (!new URL(url).hostname.endsWith("planningjobs.com.au")) return;
        const normal = raw
          .replace(
            /("description"\s*:\s*)"(.*?)",\s*"identifier"\s*:/s,
            (_, key, desc) => key + JSON.stringify(desc) + ',"identifier":',
          )
          .replace(/,\s*}/g, "}");
        x = JSON.parse(normal);
      }
      for (const entry of [x, x["@graph"]].flat()) {
        if (
          entry?.["@type"] === "JobPosting" &&
          (!job || (!relevant(job.title || "") && relevant(entry.title || "")))
        )
          job = entry;
      }
    } catch {}
  });
  const a = [job?.jobLocation].flat()[0]?.address;
  const description = content(job?.description || html);
  const reportedLocation =
    [
      a?.addressLocality,
      a?.addressRegion,
      a?.addressCountry?.name || a?.addressCountry,
    ]
      .filter(Boolean)
      .join(", ") ||
    clean($(".job-location,.location").first().text()) ||
    description.match(
      /^.{1,50}, (?:VIC|NSW|QLD|ACT|SA|WA|TAS|NT)\b.*$/m,
    )?.[0] ||
    "";
  // Some Australian directories default to a foreign state. Use the stated
  // location only when the advert itself identifies the suburb and jurisdiction.
  const based = description.match(
    /\bbased in ([A-Z][a-z]+(?: [A-Z][a-z]+){0,2})\b/,
  );
  const location =
    /, AU$/i.test(reportedLocation) &&
    !a?.addressLocality &&
    based &&
    /\bVictorian planning\b/i.test(description)
      ? based[1] + ", VIC, Australia"
      : reportedLocation;
  const close = description.match(
    /\bapplications? clos(?:e|ing)(?: date)?(?: on)?\s*[:–-]?\s*(?:(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s+)?(\d{1,2})\s+([a-z]{3,9})\s+(\d{4})/i,
  );
  const stated =
    close &&
    new Date(close[1] + " " + close[2] + " " + close[3] + " 12:00 UTC");
  const deadline =
    stated && Number.isFinite(stated.getTime())
      ? stated.toISOString().slice(0, 10)
      : job?.validThrough?.slice(0, 10) || "";
  return {
    url,
    title: clean(
      job?.title || $("h1").first().text() || $("title").text().split("|")[0],
    )
      .replace(/&amp;/gi, "&")
      .replace(/\s*[-–]\s*copy$/i, ""),
    company: clean(
      job?.hiringOrganization?.name ||
        $(".company-name,.job-company,.employer-name").first().text(),
    ),
    location,
    description,
    posted: job?.datePosted?.slice(0, 10) || "",
    deadline,
    salary: description.match(/\$[\d,]{5,}(?:\s*[-–]\s*\$?[\d,]+)?/)?.[0] || "",
  };
}
export function parseEvents(html: string): EventItem[] {
  const $ = load(html),
    events: EventItem[] = [];
  $(".event-card").each((_, el) => {
    const text = (c: string) =>
      clean(
        $(el)
          .find("." + c)
          .first()
          .text(),
      );
    const title = text("title"),
      place = text("location"),
      href = $(el).find(".title a").attr("href");
    const d = new Date(
      text("date") + " " + text("month") + " " + text("year") + " 12:00 UTC",
    );
    if (
      !href ||
      !title ||
      !Number.isFinite(d.getTime()) ||
      !(
        /Melbourne|Carlton|Fitzroy|Docklands|Southbank|Richmond|Parkville|Collingwood/i.test(
          place,
        ) ||
        (/online/i.test(place) && /\bVIC\b|Melbourne/i.test(title))
      )
    )
      return;
    const date = d.toISOString().slice(0, 10);
    if (date >= today())
      events.push({
        title,
        place,
        date,
        time: text("time")
          .split(/ - |Online/)[0]
          .trim(),
        url: publicURL(new URL(href, "https://www.planning.org.au").href).href,
        info: text("description"),
      });
  });
  return events;
}
export async function research(url: string) {
  return content(await page(url)).slice(0, 2200);
}
export function jobLinks(html: string, url: string) {
  const $ = load(html),
    out: string[] = [];
  $("a[href]").each((_, el) => {
    try {
      const u = publicURL(new URL($(el).attr("href")!, url).href);
      if (
        /planner|town.planning|planning.officer|planning.consultant|planning.assistant/i.test(
          u.pathname + " " + $(el).text(),
        ) &&
        !u.pathname.endsWith(".pdf")
      )
        out.push(u.href);
    } catch {}
  });
  return [...new Set(out)].slice(0, 10);
}
export async function board(url: string): Promise<Vacancy[]> {
  const u = publicURL(url);
  if (
    !["api.lever.co", "api.ashbyhq.com", "boards-api.greenhouse.io"].includes(
      u.hostname,
    )
  )
    throw Error("Unsupported feed");
  const response = JSON.parse(await page(url));
  return (Array.isArray(response) ? response : response.jobs)
    .filter((j: any) => relevant(j.title || j.text || ""))
    .map((j: any) => ({
      title: j.title || j.text,
      company: u.pathname
        .split("/")
        .filter(Boolean)
        .filter((x) => x !== "jobs")
        .pop(),
      url: publicURL(j.hostedUrl || j.jobUrl || j.absolute_url).href,
      location: j.categories?.location || j.location?.name || j.location || "",
      description: content(
        j.descriptionPlain || j.descriptionHtml || load(j.content || "").text(),
      ),
      salary: "",
      posted: (j.publishedAt || "").slice(0, 10),
      deadline: "",
    }));
}
export async function search(query: string) {
  const r = await fetch(
    "https://api.search.brave.com/res/v1/web/search?country=AU&count=12&q=" +
      encodeURIComponent(query),
    {
      headers: { "X-Subscription-Token": process.env.BRAVE_KEY! },
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!r.ok) throw Error("Search unavailable");
  const data = await r.json();
  return (data.web?.results || []).map(
    (i: { url: string }) => i.url,
  ) as string[];
}
export function resetRules() {
  robots.clear();
}

// Public Posting API. Only request individual details for likely town planning titles.
export async function planningBoard(org: string): Promise<Vacancy[]> {
  const url =
    "https://api.smartrecruiters.com/v1/companies/" +
    encodeURIComponent(org) +
    "/postings";
  const request = async (endpoint: string) => {
    const r = await fetch(endpoint, {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw Error("Employer feed unavailable");
    return r.json();
  };
  const results = await request(url + "?country=au&q=planner&limit=100");
  const out: Vacancy[] = [];
  for (const listing of results.content
    .filter((j: { name: string }) => relevant(j.name))
    .slice(0, 8)) {
    const j = await request(url + "/" + encodeURIComponent(listing.id));
    if (j.location?.country?.toLowerCase() !== "au") continue;
    const sections = j.jobAd?.sections || {};
    const description = content(
      ["jobDescription", "qualifications", "additionalInformation"]
        .map((k) => sections[k]?.text || "")
        .join("\n"),
    );
    out.push({
      url: publicURL(j.postingUrl || j.applyUrl).href,
      title: j.name,
      company: j.company?.name || org,
      location: [j.location.city, j.location.region, "Australia"]
        .filter(Boolean)
        .join(", "),
      posted: String(j.releasedDate || "").slice(0, 10),
      deadline: "",
      salary: "",
      description,
    });
  }
  return out;
}

// These directories mix other council occupations with planning roles.
// Follow individual posting links only, and still assess the full advert.
export function councilLinks(html: string, url: string) {
  const $ = load(html);
  const links = new Set<string>();
  $("a[href]").each((_, el) => {
    try {
      const u = publicURL(new URL($(el).attr("href")!, url).href);
      if (
        u.origin === new URL(url).origin &&
        /^\/(?:job|career\/\d+|jobs)\/[^/]+\/?$/.test(u.pathname) &&
        /planner|planning|development-assessment|development-contributions/i.test(
          u.pathname,
        ) &&
        !/\/q-|\/s-|transport-planner|water-planner|paraplanner|financial-planner|administration-officer|engineering-infrastructure/i.test(
          u.pathname,
        )
      )
        links.add(u.href);
    } catch {}
  });
  return [...links].slice(0, 24);
}

export function victoriaEvents(
  html: string,
  source: "UDIA" | "VPELA",
  day = today(),
) {
  const $ = load(html),
    out: EventItem[] = [];
  const udia = source === "UDIA";
  $(udia ? ".events-content" : ".card-body .details").each((_, el) => {
    const card = $(el);
    const text = (selector: string) =>
      clean(card.find(selector).first().text());
    const title = text(udia ? ".event-title" : "h4");
    const place = text(udia ? ".event-location p" : "p:has(.image3)");
    const cost = text(udia ? ".event-price p" : "p:has(.image2)");
    const dateText = text(udia ? ".event-date p" : "p:has(.image1)");
    const match = dateText.match(
      /\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\s+(\d{4})\s+(\d{1,2}:\d{2}\s*[AP]M)\b/i,
    );
    const href = card.find("a[href]").first().attr("href");
    if (
      !match ||
      !title ||
      !href ||
      !/Melbourne|Southbank|Docklands|Carlton|Fitzroy|Richmond|Park Hyatt, 1 Parliament Square|Crown Palladium|RACV (City )?Club|477 Collins St|6 Riverside Quay|Bells Hotel/i.test(
        place,
      )
    )
      return;
    const d = new Date(
      match[1] + " " + match[2] + " " + match[3] + " 12:00 UTC",
    );
    if (!Number.isFinite(d.getTime()) || d.getUTCDate() !== Number(match[1]))
      return;
    const date = d.toISOString().slice(0, 10);
    if (date < day) return;
    try {
      const link = publicURL(
        new URL(
          href,
          udia ? "https://udiavic.com.au/" : "https://vpela.org.au/",
        ).href,
      );
      if (
        !(
          udia
            ? ["udiavic.com.au", "udiavic123456.my.site.com"]
            : ["www.vpela.org.au", "vpela.org.au"]
        ).includes(link.hostname)
      )
        return;
      // The UDIA enquiry URL is shared by events awaiting a registration page.
      if (udia && link.pathname.startsWith("/eventregistrationenquiry"))
        link.hash =
          date + "-" + title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      out.push({
        title,
        place,
        date,
        time: match[4],
        url: link.href,
        cost: cost.replace("$ ", "$"),
        info:
          source +
          " Victoria · Confirm availability and registration with the organiser.",
      });
    } catch {}
  });
  return out;
}
