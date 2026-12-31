"use client";
import React, { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  BriefcaseBusiness,
  ClipboardCheck,
  Send,
  CalendarDays,
  Building2,
  ChartNoAxesCombined,
  UserRound,
  Settings2,
  Users,
  ChevronRight,
  ArrowRight,
  ArrowUpRight,
  Plus,
  RefreshCw,
  Menu,
  X,
  Bookmark,
  MapPin,
  Check,
  MessageSquarePlus,
  CircleHelp,
  CircleAlert,
  ShieldCheck,
  FileText,
  Clock3,
  Search,
  SlidersHorizontal,
  LogOut,
  CheckCircle2,
  BookOpen,
  Inbox,
  ArrowLeft,
  Globe2,
  FlaskConical,
  Download,
  Mail,
  Link2,
  Trash2,
  MessagesSquare,
  CornerDownLeft,
  History,
  ExternalLink,
} from "lucide-react";
import {
  canEdit,
  dailyPicks,
  matchesJobTitle,
  dailyTarget,
  sponsorLabels,
  sponsorStatus,
  rankJobs,
  scanStatus,
  workDays,
  checkDraft,
  coach,
  evidence,
  followup,
  later,
  today,
  attachments,
  type EventItem,
  type ClientState,
  type Job,
  type Member,
  type Docs,
} from "../lib/shared";
import { Logo, Skyline } from "./skyline";
import { WorkspaceTour } from "./tour";
import prefs from "./preferences.json";
import {
  Panels,
  Insights,
  Network,
  Accounts,
  Ideas,
  Profile,
  Setup,
  Entry,
} from "./views";
const nav = [
  ["Overview", LayoutDashboard],
  ["Job feed", BriefcaseBusiness],
  ["Review queue", ClipboardCheck],
  ["Applications", Send],
  ["Networking", CalendarDays],
  ["Employers", Building2],
  ["Insights", ChartNoAxesCombined],
  ["Profile & portfolio", UserRound],
  ["Accounts", Users],
  ["Settings", Settings2],
] as const;
const initials = (x: string) =>
  x
    .split(/[ .@]/)
    .slice(0, 2)
    .map((y) => y[0])
    .join("")
    .toUpperCase();
export const fmt = (s: string) =>
  s
    ? new Date(s + "T12:00Z").toLocaleDateString("en-AU", {
        month: "short",
        day: "numeric",
        year: s.slice(0, 4) === today().slice(0, 4) ? undefined : "numeric",
      })
    : "Open";
const time = (s: string) =>
  s
    ? new Date(s).toLocaleTimeString("en-AU", {
        timeZone: "Australia/Melbourne",
        minute: "2-digit",
        hour: "numeric",
      })
    : "";
export type Context = {
  s: ClientState;
  edit: boolean;
  go: (p: number) => void;
  run: (
    op: string,
    value?: unknown,
    id?: string,
    email?: string,
    rev?: number,
  ) => Promise<boolean>;
  show: (m: string) => void;
  notice: (m: string) => void;
};
export function Out({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return /^https:\/\//i.test(href) ? (
    <a target="_blank" rel="noreferrer" href={href}>
      {children} <ArrowUpRight />
    </a>
  ) : null;
}
export function Empty({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <span className="tile">
        <Inbox />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  );
}
export function documentURL(s: ClientState, id: string, kind: string) {
  return (
    "/api/document?" +
    (s.practice ? "practice&" : "") +
    "id=" +
    id +
    "&kind=" +
    kind
  );
}
export function Downloads({ href }: { href: string }) {
  return (
    <span className="row">
      <a className="btn" href={href}>
        <Download />
        PDF
      </a>
      <a className="btn" href={href + "&docx"}>
        Word
      </a>
    </span>
  );
}
export default function App({
  initial,
  memberKey,
}: {
  initial: ClientState;
  memberKey: string;
}) {
  const tourKey = "fieldwork:tour:v1:" + memberKey;
  const [tour, setTour] = useState(false);
  const [s, set] = useState(initial),
    [p, page] = useState(0),
    [menu, setMenu] = useState(false),
    [modal, show] = useState(""),
    [selected, select] = useState(""),
    [toast, notice] = useState(""),
    [busy, wait] = useState(false),
    [filter, F] = useState(""),
    [sponsor, setSponsor] = useState(""),
    [region, R] = useState(""),
    [sort, S] = useState(prefs.sort),
    [tab, T] = useState("Active"),
    [drag, D] = useState("");
  const { admin, owner, candidate } = s.bio;
  const current = useRef(0);
  const edit = canEdit(s.me);
  function go(n: number) {
    page(n);
    select("");
    setMenu(false);
    show("");
    F("");
    setSponsor("");
    T(n === 1 ? "Daily picks" : "Active");
    R("");
    window.scrollTo(0, 0);
  }
  async function run(
    op: string,
    value?: unknown,
    id?: string,
    email?: string,
    rev?: number,
  ) {
    const seq = ++current.current;
    if (op !== "read") wait(true);
    try {
      const r = await fetch("/api/actions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          op,
          value,
          id,
          email,
          rev,
          practice: op === "switch" ? !s.practice : s.practice,
          ...(op === "switch" ? { op: "read" } : {}),
        }),
      });
      const data = await r.json();
      if (data.error) {
        if (data.error === "Sign in again") location.reload();
        throw Error(data.error);
      }
      if (seq === current.current) set(data);
      if (op === "switch") go(0);
      if (op === "send") {
        const result = data.jobs.find((j: Job) => j.id === id);
        notice(
          result?.stage === "Accepted"
            ? "Email accepted. Check Sent Items for confirmation."
            : "Delivery uncertain. Check Sent Items before taking any further action.",
        );
      } else if (op === "checkNylas")
        notice("Nylas credentials, callback and Microsoft connector verified.");
      else if (op === "buildFeature") notice("AI proposal ready for review");
      else if (["publishFeature", "restoreFeature"].includes(op))
        notice("Release queued for GitHub Actions");
      else if (!["read", "switch", "star", "suggest"].includes(op))
        notice(
          op === "scan"
            ? "Scan queued"
            : op === "import"
              ? "Application prepared"
              : op === "account"
                ? "Account access updated"
                : "Changes saved",
        );
      return true;
    } catch (e) {
      if (op !== "read") notice((e as Error).message);
      return false;
    } finally {
      if (op !== "read") wait(false);
    }
  }
  useEffect(() => {
    // A private launcher may be used while another account is signed in.
    if (location.hash.startsWith("#key=")) {
      location.replace("/?signin=1" + location.hash);
      return;
    }
    const status = new URLSearchParams(location.search).get("mail");
    if (status) {
      go(9);
      notice(
        status === "connected" && initial.mail
          ? "Outlook connected through Nylas."
          : "Could not connect. Check the candidate’s account and permissions.",
      );
      history.replaceState(null, "", "/");
    } else {
      try {
        setTour(!localStorage.getItem(tourKey));
      } catch {
        setTour(true);
      }
    }
  }, [initial, tourKey]);
  useEffect(() => {
    const id = setInterval(
      () => {
        if (!busy && !document.hidden) void run("read");
      },
      modal === "Ideas" ? 3000 : 20000,
    );
    return () => clearInterval(id);
  }, [busy, modal, s.practice]);
  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => notice(""), 4200);
      return () => clearTimeout(id);
    }
  }, [toast]);
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        show("");
        setMenu(false);
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, []);
  const ctx = { s, edit, go, run, show, notice };
  const open = (id: string) => {
    select(id);
    scrollTo(0, 0);
  };
  const j = s.jobs.find((x) => x.id === selected);
  const openJobs = s.jobs
    .filter(
      (j) =>
        !j.sent &&
        j.stage !== "Dismissed" &&
        (!j.deadline || j.deadline >= today()),
    )
    .sort(rankJobs);
  const excluded =
    "excludeTitleWords" in prefs ? (prefs.excludeTitleWords as string[]) : [];
  const active = openJobs.filter((job) => matchesJobTitle(job.title, excluded));
  const { picks, fresh } = dailyPicks(active);
  const pending = openJobs.filter((j) => j.stage === "Draft"),
    sent = s.jobs.filter((j) => j.sent),
    events = s.events
      .filter((e) => e.date >= today())
      .sort((a, b) => a.date.localeCompare(b.date));
  const follow = sent.filter(
    (j) =>
      ["Submitted", "Accepted"].includes(j.stage) &&
      !j.followed &&
      workDays(j.sent!) >= 7,
  );
  const due = active.filter(
    (j) => j.deadline && j.deadline <= later(prefs.deadlineDays),
  );
  const metrics = [
    {
      label: "Open matches",
      n: active.length,
      to: 1,
      Icon: BriefcaseBusiness,
      caption:
        active.filter((j) => sponsorStatus(j) === "offered").length +
        " mention sponsorship offers",
    },
    {
      label: "To review",
      n: pending.length,
      to: 2,
      Icon: ClipboardCheck,
      caption: "Applications drafted",
    },
    {
      label: "Submitted",
      n: sent.length,
      to: 3,
      Icon: Send,
      caption: "Across all channels",
    },
    {
      label: "Interviews",
      n: sent.filter((j) => j.interview).length,
      to: 6,
      Icon: MessagesSquare,
      caption: "All time",
    },
  ];
  function jobs(list: Job[]) {
    return list.length ? (
      list.map((j) => (
        <div className="job" key={j.id}>
          <span className="initials">{initials(j.company)}</span>
          <button className="jobInfo" onClick={() => open(j.id)}>
            <strong>{j.title}</strong>
            <span>
              {j.company} · {j.location}
            </span>
            <Sponsorship job={j} />
            {p === 1 && (
              <span>
                {j.found === today() ? "Found today" : "Found " + fmt(j.found)}
                {j.deadline && (
                  <span className="compact-deadline">
                    {" "}
                    · Closes {fmt(j.deadline)}
                  </span>
                )}
              </span>
            )}
          </button>
          <div className="score">
            <b>{j.score}% fit</b>
            <span>
              {j.deadline ? "Closes " + fmt(j.deadline) : fmt(j.found)}
            </span>
          </div>
          {edit && (
            <button
              className="icon"
              aria-label="Save job"
              onClick={() => run("star", null, j.id, undefined, j.revision)}
            >
              <Bookmark fill={j.saved ? "currentColor" : "none"} />
            </button>
          )}
          <button
            onClick={() => open(j.id)}
            className="icon"
            aria-label="Open application"
          >
            <ChevronRight />
          </button>
        </div>
      ))
    ) : (
      <Empty
        title={
          filter || region || sponsor
            ? "No results"
            : p === 2
              ? "You’re all caught up"
              : "No open matches yet"
        }
        text={
          filter || region || sponsor
            ? "Try a different search."
            : "Run a full search or import a current Australian town planning vacancy."
        }
      >
        {edit && (
          <button onClick={() => show("Import vacancy")}>
            <Plus />
            Import vacancy
          </button>
        )}
      </Empty>
    );
  }
  const sorted = (
    tab === "Dismissed"
      ? s.jobs.filter((x) => x.stage === "Dismissed")
      : p === 2
        ? pending
        : tab === "Daily picks"
          ? picks
          : tab === "Saved"
            ? openJobs
            : active
  )
    .filter(
      (x) =>
        (tab !== "Saved" || x.saved) &&
        (!sponsor || sponsorStatus(x) === sponsor) &&
        [x.company, x.location, x.title, x.salary, x.description]
          .join(" ")
          .toLowerCase()
          .includes(filter.toLowerCase()) &&
        (!region || x.location === region),
    )
    .sort((a, b) =>
      sort === "Newest"
        ? b.found.localeCompare(a.found)
        : sort === "Closing soon"
          ? (a.deadline || "z").localeCompare(b.deadline || "z")
          : rankJobs(a, b),
    );
  const checklist: [string, boolean, () => void][] = [
    ["Complete your profile", !!s.profile.availability, () => go(7)],
    ["Verify work rights", s.profile.verified, () => go(7)],
    ["Connect Outlook", s.mail, () => go(9)],
  ];
  const scan = scanStatus(s);
  const earlier = picks.filter((j) => j.found !== today()).length;
  const searchBar = !s.practice && (
    <section className="full-search" aria-label="Daily job search">
      <div aria-live="polite">
        <strong>
          {fresh.length} new open {fresh.length === 1 ? "job" : "jobs"} today ·
          Goal {dailyTarget}
        </strong>
        <p>
          {scan === "Queued"
            ? s.shared
              ? "Queued for the local worker. Allow up to 30 minutes for it to start."
              : "Waiting for the search worker."
            : scan === "Running"
              ? "Checking jobs, watched employers and networking events…"
              : p === 1
                ? picks.length +
                  " daily picks · " +
                  earlier +
                  " from earlier searches. Active also includes expressions of interest."
                : "Search jobs, watched employers and networking events. No applications are sent."}
        </p>
      </div>
      {edit && (
        <button
          className="primary"
          disabled={busy || scan !== "Idle"}
          onClick={() => run("scan")}
        >
          <RefreshCw className={scan === "Running" ? "spin" : ""} />
          {scan === "Queued"
            ? "Search queued"
            : scan === "Running"
              ? "Searching…"
              : "Run full search"}
        </button>
      )}
    </section>
  );
  const ship = s.me.email === admin || s.me.ship;
  return (
    <div className={"shell " + prefs.accent + " " + prefs.density}>
      {menu && <div className="veil" onClick={() => setMenu(false)} />}
      <aside className={"side " + (menu ? "open" : "")}>
        <Logo />
        <small>WORKSPACE</small>
        {nav.map(([label, Icon], i) =>
          i === 8 && s.me.email !== admin && s.me.email !== owner ? null : (
            <React.Fragment key={i}>
              {i === 7 && <small>MANAGE</small>}
              <button onClick={() => go(i)} className={p === i ? "active" : ""}>
                <Icon />
                {label}
                {i === 2 && pending.length > 0 && <em>{pending.length}</em>}
              </button>
            </React.Fragment>
          ),
        )}
        <div className="spacer" />
        <button onClick={() => show("Ideas")} className="ideaBtn">
          <MessageSquarePlus />
          Suggestions
          <ArrowUpRight />
        </button>
        <footer>
          <span className="avatar">{initials(s.me.email.split("@")[0])}</span>
          <div>
            <strong>{s.me.email.split("@")[0]}</strong>
            <span>
              {s.me.email === admin
                ? "Administrator"
                : s.me.email === owner
                  ? "Candidate"
                  : s.me.role}
            </span>
          </div>
          <button
            title="Sign out"
            onClick={async () => {
              await fetch("/api/auth/logout", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
              });
              location.replace("/");
            }}
          >
            <LogOut />
          </button>
        </footer>
      </aside>
      <main className="work">
        <header>
          <button
            aria-label="Navigation"
            className="mobile icon"
            onClick={() => setMenu(true)}
          >
            <Menu />
          </button>
          <b>{nav[p][0]}</b>
          <span className="spacer" />
          <button
            className="subtle tour-trigger"
            aria-label="Workspace tour"
            title="Workspace tour"
            onClick={() => setTour(true)}
          >
            <CircleHelp />
            Take tour
          </button>
          {s.preview && (
            <button
              className="subtle"
              aria-label={s.practice ? "Exit practice" : "Try practice mode"}
              onClick={() => run("switch")}
            >
              <FlaskConical />
              {s.practice ? "Exit practice" : "Try practice mode"}
            </button>
          )}
          <button
            className="mobile icon"
            aria-label="Suggestions"
            onClick={() => show("Ideas")}
          >
            <MessageSquarePlus />
          </button>
          {edit && (
            <button
              className="primary"
              aria-label="Import job"
              onClick={() => show("Import vacancy")}
            >
              <Plus />
              Import job
            </button>
          )}
        </header>
        {(s.preview || s.practice) && (
          <div className="banner">
            {s.practice
              ? "Practice workspace · Sample data only"
              : "Local preview · Sending disabled"}
          </div>
        )}
        <div className="content">
          {j ? (
            <Detail
              key={j.id + "-" + j.revision + "-" + j.stage}
              ctx={ctx}
              j={j}
              back={() => select("")}
            />
          ) : p === 0 ? (
            <>
              <div className="hero">
                <Skyline />
                <section>
                  <small>
                    {new Date()
                      .toLocaleDateString("en-AU", {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        timeZone: "Australia/Melbourne",
                      })
                      .toUpperCase()}
                  </small>
                  <h1>Hello, {candidate.split(" ")[0]}.</h1>
                  <p>
                    {pending.length
                      ? pending.length +
                        " application" +
                        (pending.length === 1 ? " is" : "s are") +
                        " ready for review."
                      : "Your town planning search across Australia."}
                  </p>
                  <button
                    className="primary"
                    onClick={() => go(pending.length ? 2 : 1)}
                  >
                    {pending.length
                      ? "Review applications"
                      : "Explore job feed"}
                    <ArrowRight />
                  </button>
                </section>
              </div>
              {searchBar}
              <div className="split headline">
                <h2>{prefs.heading}</h2>
                <span className="muted">
                  {s.lastScan
                    ? "Last scan " +
                      fmt(today(new Date(s.lastScan))) +
                      ", " +
                      time(s.lastScan)
                    : "Awaiting first scan"}{" "}
                </span>
              </div>
              <div className="metrics">
                {metrics.map(({ label, n, to, Icon, caption }) => (
                  <button key={label} onClick={() => go(to)}>
                    <div className="split">
                      <span className="tile">
                        <Icon />
                      </span>
                      <ArrowUpRight />
                    </div>
                    <div className="metric">
                      <strong>{n}</strong>
                      {label}
                    </div>
                    <span>{caption}</span>
                  </button>
                ))}
              </div>
              <Panels ctx={ctx} open={open} />
              <div className="cols">
                <div className="stack">
                  <section className="card flush">
                    <div className="split">
                      <h3>Top matches</h3>
                      <button className="link" onClick={() => go(1)}>
                        View all <ArrowRight />
                      </button>
                    </div>
                    {jobs(active.slice(0, 4))}
                  </section>
                  {!!(follow.length + due.length) && (
                    <section className="card">
                      <h3>Needs attention</h3>
                      {[...follow, ...due].map((x) => (
                        <button
                          key={x.id}
                          className="line"
                          onClick={() => open(x.id)}
                        >
                          {x.company}
                          <b>
                            {x.sent ? "Follow up" : "Due " + fmt(x.deadline)}
                          </b>
                        </button>
                      ))}
                    </section>
                  )}
                </div>
                <div className="stack">
                  {prefs.showEvents && (
                    <section className="card">
                      <div className="split">
                        <h3>Upcoming events</h3>
                        <button
                          className="icon"
                          title="Networking"
                          onClick={() => go(4)}
                        >
                          <ArrowRight />
                        </button>
                      </div>
                      {events.length ? (
                        events.slice(0, 2).map((e) => (
                          <button
                            key={e.url}
                            className="event"
                            onClick={() => go(4)}
                          >
                            <DateBox date={e.date} />
                            <span>
                              <b>{e.title}</b>
                              <span>
                                {e.place} · {e.time}
                              </span>
                            </span>
                          </button>
                        ))
                      ) : (
                        <p>
                          New Melbourne events will appear here after the next
                          scan.
                        </p>
                      )}
                    </section>
                  )}
                  {prefs.showChecklist && (
                    <section className="card">
                      <div className="split">
                        <h3>Application setup</h3>
                        <span className="pill">
                          {checklist.filter((x) => x[1]).length} / 3
                        </span>
                      </div>
                      {checklist.map(([label, done, fn]) => (
                        <button className="line" key={label} onClick={fn}>
                          <CheckCircle2
                            color={done ? "var(--accent)" : "#b4bfb7"}
                          />
                          {label}
                          <ChevronRight />
                        </button>
                      ))}
                    </section>
                  )}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="title">
                <small>
                  {
                    [
                      "WORKSPACE",
                      "AUSTRALIA · SPONSORSHIP FIRST",
                      "DRAFT APPLICATIONS",
                      "TRACK PROGRESS",
                      "MELBOURNE & ONLINE",
                      "RESEARCH",
                      "PERFORMANCE",
                      "CANDIDATE",
                      "ACCESS CONTROL",
                      "WORKSPACE",
                    ][p]
                  }
                </small>
                <h1>{nav[p][0]}</h1>
              </div>
              {p === 1 && searchBar}
              {p <= 2 ? (
                <>
                  <div className="toolbar">
                    <label className="search">
                      <Search />
                      <input
                        placeholder="Search title, employer, salary…"
                        value={filter}
                        onChange={(e) => F(e.target.value)}
                      />
                    </label>
                    <select
                      aria-label="Location"
                      value={region}
                      onChange={(e) => R(e.target.value)}
                    >
                      <option value="">All locations</option>
                      {[...new Set(openJobs.map((j) => j.location))].map(
                        (x) => (
                          <option key={x}>{x}</option>
                        ),
                      )}
                    </select>
                    <select
                      aria-label="Sponsorship"
                      value={sponsor}
                      onChange={(e) => setSponsor(e.target.value)}
                    >
                      <option value="">All sponsorship statuses</option>
                      <option value="offered">Offered or considered</option>
                      <option value="unconfirmed">Unconfirmed</option>
                      <option value="unavailable">Unavailable</option>
                    </select>
                    <select
                      aria-label="Sort"
                      value={sort}
                      onChange={(e) => S(e.target.value)}
                    >
                      {["Best match", "Newest", "Closing soon"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </div>
                  {p === 1 && (
                    <div className="split">
                      <Tabs
                        items={["Daily picks", "Active", "Saved", "Dismissed"]}
                        value={tab}
                        set={T}
                      />
                    </div>
                  )}
                  <section className="card flush">{jobs(sorted)}</section>
                </>
              ) : p === 3 ? (
                <>
                  <p>
                    Drag a submitted application to update its stage, or open it
                    for notes and interview preparation.
                  </p>
                  <div className="board">
                    {[
                      "Approved",
                      "Submitted",
                      "Screening",
                      "Interview",
                      "Offer",
                      "Rejected",
                      "Withdrawn",
                    ].map((k) => (
                      <section
                        key={k}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          const t = sent.find((j) => j.id === drag);
                          if (t && k !== "Approved")
                            run("stage", k, t.id, undefined, t.revision);
                        }}
                      >
                        <b>{k}</b>
                        {s.jobs
                          .filter(
                            (x) =>
                              x.stage === k ||
                              (k === "Submitted" &&
                                [
                                  "Sending",
                                  "Check receipt",
                                  "Accepted",
                                ].includes(x.stage)),
                          )
                          .map((x) => (
                            <button
                              draggable={edit && !!x.sent}
                              onDragStart={() => D(x.id)}
                              key={x.id}
                              onClick={() => open(x.id)}
                            >
                              <strong>{x.title}</strong>
                              {x.company}
                              <span>
                                {x.stage} · {fmt(x.sent || x.found)}
                              </span>
                            </button>
                          ))}
                      </section>
                    ))}
                  </div>
                </>
              ) : p === 4 ? (
                <Network ctx={ctx} />
              ) : p === 5 ? (
                <Employers ctx={ctx} />
              ) : p === 6 ? (
                <Insights s={s} />
              ) : p === 7 ? (
                <Profile ctx={ctx} />
              ) : p === 8 ? (
                <Accounts ctx={ctx} />
              ) : (
                <Setup ctx={ctx} />
              )}
            </>
          )}
        </div>
      </main>
      {tour && (
        <WorkspaceTour
          s={s}
          onClose={(destination) => {
            if (
              typeof destination === "number" &&
              (selected || (destination !== p && [7, 8].includes(p))) &&
              !confirm("Leave this screen? Any unsaved edits will be lost.")
            )
              return;
            try {
              localStorage.setItem(tourKey, "seen");
            } catch {
              // Storage may be blocked. Always let the member close the tour.
            }
            setTour(false);
            if (typeof destination === "number") go(destination);
            else if (destination === "import") show("Import vacancy");
            else if (destination === "ideas") show("Ideas");
          }}
        />
      )}
      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) show("");
          }}
        >
          <aside role="dialog" className="drawer">
            <div className="split">
              <h2>{modal === "Ideas" ? "Suggestions" : modal}</h2>
              <button className="icon" onClick={() => show("")}>
                <X />
              </button>
            </div>
            {modal === "Ideas" ? (
              <Ideas ctx={ctx} ship={!!ship} />
            ) : (
              <Entry ctx={ctx} mode={modal} />
            )}
          </aside>
        </div>
      )}
      {busy && <div className="loading" />}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </div>
  );
}
export function Tabs({
  items,
  value,
  set,
}: {
  items: string[];
  value: string;
  set: (v: string) => void;
}) {
  return (
    <div className="tabs">
      {items.map((x) => (
        <button
          key={x}
          onClick={() => set(x)}
          className={x === value ? "current" : ""}
        >
          {x}
        </button>
      ))}
    </div>
  );
}
export function DateBox({ date }: { date: string }) {
  return (
    <span className="date">
      {date.slice(-2)}
      <small>{fmt(date).split(" ")[1]}</small>
    </span>
  );
}
function Employers({ ctx: { s, edit, run, show } }: { ctx: Context }) {
  return (
    <>
      <div className="split">
        <p>
          Track employers and connect public careers feeds. Watchlist entries
          alone do not confirm sponsorship.
        </p>
        {edit && (
          <button onClick={() => show("Add employer")}>
            <Plus />
            Employer
          </button>
        )}
      </div>
      <div className="cards">
        {[
          ...new Set([
            ...s.watch.map((w) => w.name),
            ...s.jobs.map((j) => j.company),
          ]),
        ].map((name) => {
          const w = s.watch.find((w) => w.name === name);
          return (
            <section className="card" key={name}>
              <div className="split">
                <h3>{name}</h3>
                {w && edit && (
                  <button
                    className="icon"
                    title="Remove from watchlist"
                    onClick={() => run("unwatch", null, name)}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
              {w?.url ? (
                <Out href={w.url}>Careers feed</Out>
              ) : (
                <p>Connect a feed by adding this name with its URL.</p>
              )}
              {s.jobs
                .filter((j) => j.company === name)
                .map((j) => (
                  <p key={j.id}>
                    <Out href={j.url}>{j.title}</Out>
                    <br />
                    {j.quote || sponsorLabels[sponsorStatus(j)]}
                  </p>
                ))}
            </section>
          );
        })}
      </div>
    </>
  );
}

function Sponsorship({ job, detail = false }: { job: Job; detail?: boolean }) {
  const status = sponsorStatus(job);
  return (
    <span className={(detail ? "proof " : "quote ") + status}>
      {status === "offered" ? <ShieldCheck /> : <CircleAlert />}
      {status === "offered" ? job.quote : sponsorLabels[status]}
      {detail &&
        status !== "offered" &&
        ". Check work eligibility and future sponsorship needs before applying."}
    </span>
  );
}
function Detail({
  ctx: { s, edit, run, notice },
  j,
  back,
}: {
  ctx: Context;
  j: Job;
  back: () => void;
}) {
  const { projects, owner, candidate } = s.bio;
  const [d, set] = useState(j.docs),
    [tab, T] = useState(j.sent ? "Progress" : "Letter"),
    [q, Q] = useState(0),
    [answer, A] = useState("");
  const dirty = JSON.stringify(d) !== JSON.stringify(j.docs),
    can = s.me.email === owner || s.me.delegated,
    writable = edit && ["Draft", "Approved"].includes(j.stage);
  const act = (op: string, value?: unknown) =>
    run(op, value, j.id, undefined, j.revision);
  const { issues, score } = checkDraft({ ...j, docs: d }, s.bio);
  const fields = {
    Letter: "letter",
    Résumé: "resume",
    Criteria: "criteria",
    Portfolio: "portfolio",
    Screening: "answers",
    Email: "email",
  } as const;
  const key = fields[tab as keyof typeof fields];
  const questions = coach(j);
  const hint = evidence(questions[q], j.track);
  const confirmAct = (op: string, prompt: string) => {
    if (confirm(prompt)) void act(op, true);
  };
  return (
    <>
      <button
        className="link"
        onClick={() => {
          if (!dirty || confirm("Discard unsaved edits?")) back();
        }}
      >
        <ArrowLeft />
        Back
      </button>
      <div className="title">
        <h1>{j.title}</h1>
        <p>
          {j.company} · {j.location} · {j.stage} · Version {j.revision}
        </p>
      </div>
      <div className="cols details">
        <section className="card">
          <Tabs
            items={[...Object.keys(fields), "Review", "Progress", "Interview"]}
            value={tab}
            set={T}
          />
          {key ? (
            <>
              <div className="split">
                <h3>{tab}</h3>
                {key !== "email" && !dirty && (
                  <Downloads href={documentURL(s, j.id, key)} />
                )}
              </div>
              {key === "email" && (
                <label>
                  Application email address from listing
                  <input
                    type="email"
                    disabled={!writable}
                    value={d.to}
                    placeholder="Leave blank for portal submissions"
                    onChange={(e) => set({ ...d, to: e.target.value })}
                  />
                </label>
              )}
              <textarea
                className="sheet"
                aria-label={tab}
                readOnly={!writable}
                value={d[key]}
                onChange={(e) => set({ ...d, [key]: e.target.value })}
              />
              {(key === "criteria" || key === "portfolio") && (
                <label className="row">
                  <input
                    type="checkbox"
                    disabled={!writable}
                    checked={
                      key === "criteria"
                        ? d.includeCriteria
                        : d.includePortfolio
                    }
                    onChange={(e) =>
                      set({
                        ...d,
                        [key === "criteria"
                          ? "includeCriteria"
                          : "includePortfolio"]: e.target.checked,
                      })
                    }
                  />
                  Attach to email
                </label>
              )}
              {key === "answers" && (
                <p>
                  Confirm each answer in the portal. Immigration declarations
                  require candidate verification.
                </p>
              )}
              {writable && (
                <div className="toolbar">
                  <button
                    className="primary"
                    disabled={!dirty}
                    onClick={() => act("save", d)}
                  >
                    Save revision
                  </button>
                  <button
                    disabled={dirty}
                    onClick={() =>
                      confirmAct(
                        "regenerate",
                        "Replace the current draft with a new profile-based version?",
                      )
                    }
                  >
                    Rebuild
                  </button>
                  {s.profile.ai &&
                    s.cloud &&
                    j.stage === "Draft" &&
                    !s.practice && (
                      <button disabled={dirty} onClick={() => act("refine")}>
                        AI rewrite & review
                      </button>
                    )}
                  <button onClick={() => T("Review")}>
                    Review <ArrowRight />
                  </button>
                </div>
              )}
              {j.history.length > 0 && (
                <details>
                  <summary>Earlier versions</summary>
                  {j.history.map((h, i) => (
                    <details key={i}>
                      <summary>{h.date}</summary>
                      <p className="pre">{h.docs[key]}</p>
                      {writable && (
                        <button onClick={() => set(h.docs)}>
                          Restore to editor
                        </button>
                      )}
                    </details>
                  ))}
                </details>
              )}
            </>
          ) : tab === "Review" ? (
            <>
              <h2>Application check · {score}/100</h2>
              <p>
                Checklist score only. Verify every claim against your
                experience.
              </p>
              {issues.map((x) => (
                <p key={x} className="warn">
                  {x}
                </p>
              ))}
              <p>
                {j.review || "Local checks completed. AI review has not run."}
              </p>
              <h3>Selection criteria</h3>
              {j.requirements.map((r, i) => (
                <p key={i}>
                  {r}
                  <br />
                  <b>
                    {projects[evidence(r, j.track)]?.name ||
                      "Review supporting evidence"}
                  </b>
                </p>
              ))}
              {!j.requirements.length && (
                <p>
                  Check the original position description for separate criteria.
                </p>
              )}
              <h3>Submission summary</h3>
              <Sponsorship job={j} detail />
              <p>
                {d.to ? owner + " → " + d.to : "Employer portal"} ·{" "}
                {attachments(d).join(", ")}
              </p>
              {j.stage === "Draft" && can && (
                <button
                  className="primary"
                  disabled={dirty || !!issues.length}
                  onClick={() =>
                    confirmAct(
                      "approve",
                      "I have verified the vacancy, eligibility, recipient, attachments and all statements in this revision.",
                    )
                  }
                >
                  Approve revision
                </button>
              )}
              {j.stage === "Approved" &&
                j.approved?.by === s.me.email &&
                (d.to ? (
                  <button
                    className="primary"
                    disabled={!s.live || dirty || !s.mail}
                    onClick={() =>
                      confirmAct(
                        "send",
                        "Send this package from " + owner + " to " + d.to + "?",
                      )
                    }
                  >
                    Send via {s.mailProvider ?? "Outlook"}
                  </button>
                ) : (
                  <button
                    disabled={dirty}
                    onClick={() =>
                      confirmAct(
                        "confirm",
                        "Did you submit this application on the employer’s portal?",
                      )
                    }
                  >
                    Confirm portal submission
                  </button>
                ))}
              {!can && (
                <p className="warn">
                  Final approval requires the candidate or an authorised
                  delegate.
                </p>
              )}
              {(!s.live || !s.mail) && (
                <p>
                  Email delivery disabled. Check Settings for setup details.
                </p>
              )}
              {writable && !s.practice && (
                <button
                  disabled={dirty}
                  onClick={async () => {
                    await navigator.clipboard.writeText(
                      JSON.stringify({
                        name: candidate,
                        email: owner,
                        phone: s.profile.phone,
                        linkedin: s.profile.linkedin,
                        letter: d.letter,
                        host: new URL(j.url).hostname,
                      }),
                    );
                    notice("Copied for the Fieldwork browser extension");
                  }}
                >
                  Copy portal prefill
                </button>
              )}
            </>
          ) : tab === "Progress" ? (
            <>
              <h3>{j.stage}</h3>
              {j.sent && edit && (
                <div className="toolbar">
                  {[
                    "Submitted",
                    "Screening",
                    "Interview",
                    "Offer",
                    "Rejected",
                    "Withdrawn",
                  ].map((k) => (
                    <button
                      key={k}
                      disabled={j.stage === k || j.stage === "Sending"}
                      onClick={() => act("stage", k)}
                    >
                      {k}
                    </button>
                  ))}
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  act("notes", {
                    notes: f.get("notes"),
                    referral: f.has("referral"),
                    followed: f.has("followed"),
                  });
                }}
              >
                <label>
                  Feedback, referrals and next steps
                  <textarea name="notes" defaultValue={j.notes} />
                </label>
                <label className="row">
                  <input
                    name="referral"
                    type="checkbox"
                    defaultChecked={j.referral}
                  />
                  Referred by a contact
                </label>
                <label className="row">
                  <input
                    name="followed"
                    type="checkbox"
                    defaultChecked={j.followed}
                  />
                  Follow-up complete
                </label>
                {edit && <button>Save notes</button>}
              </form>
              {j.sent && (
                <>
                  <h3>Follow-up draft</h3>
                  <p>
                    Check employer instructions first. {workDays(j.sent)}{" "}
                    business days since submission.
                  </p>
                  <p className="pre">{followup(j, candidate)}</p>
                </>
              )}
            </>
          ) : (
            <>
              <h3>
                Mock interview · {q + 1} / {questions.length}
              </h3>
              <h2>{questions[q]}</h2>
              <p>
                {hint >= 0
                  ? "Consider " + projects[hint].name + "."
                  : j.research.slice(0, 260) ||
                    "Use a specific example with your contribution and outcome."}
              </p>
              <textarea
                placeholder="Practise your answer…"
                value={answer}
                onChange={(e) => A(e.target.value)}
              />
              {answer && (
                <p>
                  {answer.split(/\s+/).length} words.{" "}
                  {!/\bI\b/i.test(answer) &&
                    "Describe your personal contribution. "}
                  {!/result|outcome|produced|identified|recommended|prepared|delivered/i.test(
                    answer,
                  ) && "Show the outcome. "}
                  {answer.length > 1200 && "Consider shortening your answer."}
                </p>
              )}
              <button
                onClick={() => {
                  Q((q + 1) % questions.length);
                  A("");
                }}
              >
                Next question <ArrowRight />
              </button>
            </>
          )}
        </section>
        <div className="stack">
          <section className="card">
            <div className="split">
              <h3>{j.score}% fit</h3>
              <span className="pill">{j.track}</span>
            </div>
            <Sponsorship job={j} detail />
            <p>{j.matched.join(" · ")}</p>
            {j.gaps.map((x) => (
              <p key={x} className="warn">
                {x}
              </p>
            ))}
            <p>
              Closes {fmt(j.deadline)} {j.salary}
            </p>
            <Out href={j.url}>Original listing</Out>
            <details>
              <summary>Full description</summary>
              <p className="pre">{j.description}</p>
            </details>
            {edit && !j.sent && (
              <button
                onClick={async () => {
                  if (
                    await act(j.stage === "Dismissed" ? "restore" : "dismiss")
                  )
                    back();
                }}
              >
                {j.stage === "Dismissed" ? "Restore" : "Dismiss"} application
              </button>
            )}
          </section>
          <section className="card">
            <h3>Employer research</h3>
            {j.source && <Out href={j.source}>Source</Out>}
            <p className="pre">
              {j.research ||
                "Add a public employer project or strategy page for context."}
            </p>
            {edit && j.stage === "Draft" && !s.practice && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  act("research", new FormData(e.currentTarget).get("url"));
                }}
              >
                <input type="url" required placeholder="https://…" name="url" />
                <button disabled={dirty}>Read page</button>
              </form>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
