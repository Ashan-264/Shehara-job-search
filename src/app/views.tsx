import { useState, useEffect, useRef } from "react";
import { dailyQueries, campaignQueries, hasEnded } from "../lib/scan-schedule";
import {
  Plus,
  Check,
  Send,
  ShieldCheck,
  CalendarDays,
  ArrowRight,
  Trash2,
  ArrowUpRight,
} from "lucide-react";
import {
  type Context,
  Out,
  Empty,
  DateBox,
  Tabs,
  Downloads,
  fmt,
} from "./workspace";
import {
  tracks,
  sponsorLabels,
  sponsorStatus,
  dailyTarget,
  roles,
  today,
  later,
  type Member,
  type EventItem,
  type ClientState,
  type Job,
} from "../lib/shared";
import prefs from "./preferences.json";
import { inPanel } from "./dashboard-rules";
export function Entry({
  ctx: { run, show, s, go, notice },
  mode,
}: {
  ctx: Context;
  mode: string;
}) {
  const op =
    mode === "Import vacancy" ? "import" : mode.split(" ")[1].toLowerCase();
  const form = useRef<HTMLFormElement>(null);
  const [pending, P] = useState(false);
  async function extract() {
    P(true);
    try {
      const res = await fetch("/api/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "extract",
          value: new FormData(form.current!).get("url"),
        }),
      });
      const data = await res.json();
      if (!data.vacancy) throw Error();
      for (const [k, v] of Object.entries(data.vacancy))
        if (v)
          (form.current!.elements.namedItem(k) as HTMLInputElement).value =
            String(v);
      notice("Check all extracted details");
    } catch {
      notice("Could not read this page. Paste the details below.");
    } finally {
      P(false);
    }
  }
  function input(name: string, label: string, required = true, type = "text") {
    return (
      <label>
        {label}
        <input name={name} type={type} required={required} />
      </label>
    );
  }
  return (
    <form
      ref={form}
      onSubmit={async (e) => {
        e.preventDefault();
        const data: any = Object.fromEntries(new FormData(e.currentTarget));
        if (data.km) data.km = Number(data.km);
        else delete data.km;
        if (await run(op, data)) {
          show("");
          if (op === "import") go(2);
        }
      }}
    >
      {op === "import" ? (
        <>
          <p>
            Paste the original Australian town planning advertisement. Fieldwork
            will label its sponsorship status.
          </p>
          {input("url", "Listing URL", true, "url")}
          {!s.practice && (
            <button type="button" onClick={extract} disabled={pending}>
              {pending ? "Reading…" : "Extract from URL"}
            </button>
          )}
          {input("title", "Job title")}
          {input("company", "Employer")}
          {input("location", "City and state")}
          <label>
            Full job description
            <textarea name="description" required rows={7} />
          </label>
          {input("salary", "Salary", false)}
          {input("posted", "Date posted", false, "date")}
          {input("deadline", "Closing date", false, "date")}
        </>
      ) : op === "event" ? (
        <>
          {input("title", "Event")}
          {input("url", "Registration URL", true, "url")}
          {input("date", "Date", true, "date")}
          {input("time", "Time (Melbourne)", true, "time")}
          {input("place", "Location or online")}
          {input("km", "Distance in km", false, "number")}
          {input("cost", "Price", false)}
          {input("info", "Notes", false)}
        </>
      ) : op === "contact" ? (
        <>
          {input("name", "Contact")}
          {input("company", "Organisation")}
          <label>
            Stage
            <select name="stage">
              {[
                "Identified",
                "Introduced",
                "Connected",
                "Conversation",
                "Referral",
                "Application",
                "Interview",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {input("next", "Reminder", false, "date")}
          <label>
            Notes
            <textarea name="notes" />
          </label>
        </>
      ) : (
        <>
          {input("name", "Company name")}
          {input("url", "Public careers page or JSON feed", false, "url")}
          <p>
            Use the same name to update an existing employer. Only add sources
            that permit automated reading.
          </p>
        </>
      )}
      <button className="primary">
        {op === "import" ? "Check & prepare application" : "Save"}
      </button>
    </form>
  );
}
export function Accounts({ ctx: { s, run } }: { ctx: Context }) {
  const [email, E] = useState(""),
    [role, R] = useState("Viewer"),
    [ship, S] = useState(false);
  const pick = (x?: Member) => {
    E(x?.email || "");
    R(x?.role || "Viewer");
    S(!!x?.ship);
  };
  const { admin, owner } = s.bio;
  const root = s.me.email === admin;
  return (
    <div className="stack">
      <section className="card">
        <h2>Workspace access</h2>
        <p>
          {root
            ? "Manage who can sign in, edit applications and release updates. Approvers need separate candidate consent to submit."
            : "Grant or revoke approval on your behalf. The account administrator manages all other access."}
        </p>
        {s.preview && (
          <p className="warn">
            Preview accounts are isolated. Live sign-in requires the OAuth
            configuration.
          </p>
        )}
        {root && (
          <form
            className="toolbar"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                ship &&
                !confirm(
                  "Grant this person permission to change and redeploy the app?",
                )
              )
                return;
              if (
                await run(
                  "account",
                  { role, active: true, ship },
                  undefined,
                  email.trim().toLowerCase(),
                )
              )
                pick();
            }}
          >
            <label>
              Google or Microsoft account
              <input
                required
                type="email"
                value={email}
                placeholder="name@example.com"
                onChange={(e) => E(e.target.value)}
              />
            </label>
            <label>
              Access
              <select value={role} onChange={(e) => R(e.target.value)}>
                {roles.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label className="row">
              <input
                type="checkbox"
                checked={ship}
                onChange={(e) => S(e.target.checked)}
              />
              Deploy updates
            </label>
            <button className="primary">
              <Plus />
              {s.members.some((m) => m.email === email)
                ? "Update user"
                : "Add user"}
            </button>
          </form>
        )}
        {s.members.map((x) => (
          <div key={x.email} className="account split">
            <div>
              <strong>{x.email}</strong>
              <p>
                {!x.active
                  ? "Access revoked"
                  : x.email === admin
                    ? "Administrator · Deploy"
                    : x.email === owner
                      ? "Candidate · Mailbox owner"
                      : x.role +
                        (x.ship ? " · Deploy" : "") +
                        (x.delegated ? " · Send enabled" : "")}
              </p>
            </div>
            {root && ![admin, owner].includes(x.email) && (
              <div className="row">
                <button onClick={() => pick(x)}>
                  {x.active ? "Edit" : "Restore"}
                </button>
                {x.active && (
                  <button
                    onClick={() => {
                      if (confirm("Revoke access immediately?"))
                        run(
                          "account",
                          { role: x.role, active: false, ship: false },
                          undefined,
                          x.email,
                        );
                    }}
                  >
                    Revoke
                  </button>
                )}
              </div>
            )}
            {!root &&
              x.active &&
              x.email !== owner &&
              x.role === "Approver" && (
                <button
                  onClick={() => {
                    if (
                      confirm(
                        "Change application approval and Outlook sending rights for " +
                          x.email +
                          "?",
                      )
                    )
                      run("delegate", !x.delegated, undefined, x.email);
                  }}
                >
                  {x.delegated ? "Revoke delegation" : "Delegate approval"}
                </button>
              )}
          </div>
        ))}
      </section>
      <section className="card">
        <h3>Access & activity log</h3>
        {s.audit.slice(0, 50).map((x, i) => (
          <p key={i}>{x}</p>
        ))}
      </section>
    </div>
  );
}
function DashboardDiff({ base, patch }: { base: string; patch: string }) {
  const previous = JSON.parse(base);
  return Object.entries(JSON.parse(patch))
    .filter(([key, v]) => JSON.stringify(v) !== JSON.stringify(previous[key]))
    .map(([key, v]) => (
      <div key={key}>
        <strong>{key.replace(/[A-Z]/g, (c) => " " + c.toLowerCase())}</strong>
        <pre>{JSON.stringify(v, null, 2)}</pre>
        <details>
          <summary>Current value</summary>
          <pre>{JSON.stringify(previous[key], null, 2)}</pre>
        </details>
      </div>
    ));
}
const repo = "https://github.com/Ashan-264/Shehara-job-search";
export function Ideas({
  ctx: { s, run },
  ship,
}: {
  ctx: Context;
  ship: boolean;
}) {
  const [msg, M] = useState(""),
    bottom = useRef<HTMLDivElement>(null);
  const releases = s.releases || [],
    active = releases.find((r) =>
      ["Queued", "Testing", "Deploying"].includes(r.status),
    ),
    manage = ship && s.productionReleases && !s.practice;
  const chat = s.chat || [],
    online = Date.now() - (s.runner || 0) < 45000;
  useEffect(() => {
    if (chat.length) bottom.current?.scrollIntoView();
  }, [chat.length]);
  return (
    <>
      <p>
        Share an improvement with the team.{" "}
        {s.hosted || s.shared
          ? manage
            ? "Build a dashboard feature from an idea. For AI requests, Cloudflare sends the selected suggestion and dashboard settings to Llama 3.3 70B."
            : "Release managers can turn ideas into dashboard features."
          : ship
            ? "You can review and deploy changes."
            : "Release access is managed by the administrator."}
      </p>
      <span className="pill">
        {s.hosted || s.shared
          ? "Vercel · GitHub releases"
          : online
            ? "Release runner online"
            : "Release runner offline"}
      </span>
      {manage && !!releases.length && (
        <details className="versions">
          <summary>Version history · {releases.length}</summary>
          {releases.map((r, index) => (
            <div key={r.id}>
              <b>
                v{releases.length - index} · {r.status}
              </b>{" "}
              · {new Date(r.at).toLocaleString()}
              <p>
                {r.restoredFrom
                  ? "Restored v" +
                    (releases.length -
                      releases.findIndex((x) => x.id === r.restoredFrom))
                  : index === releases.length - 1
                    ? "Original dashboard"
                    : chat.find((i) => i.id === r.idea)?.text}
              </p>
              <div className="toolbar">
                {r.commit && r.status !== "Failed" && (
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={repo + "/commit/" + r.commit}
                  >
                    {r.commit.slice(0, 7)} ↗
                  </a>
                )}
                {r.run && (
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={repo + "/actions/runs/" + r.run}
                  >
                    Build log ↗
                  </a>
                )}
                {r.status === "Previous" && (
                  <button
                    disabled={!!active}
                    onClick={() => {
                      if (
                        confirm(
                          "Restore dashboard v" +
                            (releases.length - index) +
                            " in a new GitHub commit? This replaces the current dashboard settings.",
                        )
                      )
                        run("restoreFeature", r.id, r.idea);
                    }}
                  >
                    Restore v{releases.length - index}
                  </button>
                )}
              </div>
            </div>
          ))}
        </details>
      )}
      {manage && active && (
        <p role="status">
          {active.status === "Queued"
            ? "Waiting for a GitHub runner. Tests have yet to start."
            : active.status === "Testing"
              ? "GitHub is testing the dashboard and building the app."
              : "Waiting for Vercel to serve the new version."}{" "}
          <a
            href={
              repo +
              (active.run
                ? "/actions/runs/" + active.run
                : "/actions/workflows/release.yml")
            }
            target="_blank"
            rel="noreferrer"
          >
            {active.run ? "View build log" : "View GitHub queue"} ↗
          </a>
        </p>
      )}
      <div className="thread">
        {!chat.length && (
          <>
            <h3>What would improve your day?</h3>
            <p>Try one of these requests or write your own.</p>
            {[
              "Show jobs closing in 3 days",
              "Count my saved roles that offer sponsorship",
              "Show Melbourne jobs with at least 80% fit",
              "Use a blue accent",
              "Make the layout compact",
            ].map((x) => (
              <button key={x} onClick={() => M(x)}>
                {x}
                <ArrowUpRight />
              </button>
            ))}
          </>
        )}
        {chat.map((i) => (
          <div className="bubble" key={i.id}>
            <small>
              {i.author} · {new Date(i.at).toLocaleString()}
            </small>
            <p>{i.text}</p>
            <b>
              {active?.idea === i.id && !active.restoredFrom
                ? active.status
                : i.status}
            </b>
            {["Live", "Rolled back"].includes(i.status) && (
              <button onClick={() => location.reload()}>
                Reload updated workspace
              </button>
            )}
            {i.error && <p className="warn">{i.error}</p>}
            {manage && (
              <>
                {["Suggested", "Failed", "Cancelled", "Rolled back"].includes(
                  i.status,
                ) && (
                  <button
                    className="primary"
                    disabled={!!active}
                    onClick={() => run("buildFeature", null, i.id)}
                  >
                    Build with AI
                  </button>
                )}
                {i.status === "Review" &&
                  i.patch &&
                  i.patch.startsWith("{") &&
                  i.base && (
                    <>
                      <h4>Proposed dashboard changes</h4>
                      <DashboardDiff base={i.base} patch={i.patch} />
                      <p>
                        These settings and labels will be public on GitHub.
                        Remove personal details before publishing.
                      </p>
                      <div className="toolbar">
                        <button
                          className="primary"
                          disabled={!!active}
                          onClick={() => {
                            if (
                              confirm(
                                "Publish these settings to GitHub and deploy automatically after tests pass?",
                              )
                            )
                              run("publishFeature", i.patch, i.id);
                          }}
                        >
                          Test & auto-deploy
                        </button>
                        <button
                          onClick={() => run("discardFeature", null, i.id)}
                        >
                          Discard
                        </button>
                      </div>
                    </>
                  )}
              </>
            )}
            {ship && !s.hosted && !s.shared && i.patch && (
              <details open={i.status === "Review"}>
                <summary>Source changes</summary>
                <code>{i.patch}</code>
              </details>
            )}
            {ship && !s.practice && !s.hosted && !s.shared && (
              <div className="toolbar">
                {["Suggested", "Failed", "Cancelled", "Rolled back"].includes(
                  i.status,
                ) && (
                  <button
                    disabled={!online}
                    onClick={() => run("implement", null, i.id)}
                  >
                    Implement
                  </button>
                )}
                {i.status === "Review" && (
                  <>
                    <button
                      className="primary"
                      onClick={() => {
                        if (
                          confirm(
                            "Test and deploy the displayed source changes to this app?",
                          )
                        )
                          run("deploy", i.patch, i.id);
                      }}
                    >
                      Test & deploy
                    </button>
                    <button onClick={() => run("cancel", null, i.id)}>
                      Cancel
                    </button>
                  </>
                )}
                {i.status === "Live" && (
                  <button onClick={() => run("rollback", null, i.id)}>
                    Roll back
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
        <div ref={bottom} />
      </div>
      <form
        className="chat"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run("suggest", msg)) M("");
        }}
      >
        <textarea
          placeholder="Suggest an improvement…"
          required
          minLength={3}
          maxLength={3000}
          value={msg}
          onChange={(e) => M(e.target.value)}
        />
        <button className="primary">
          <Send />
          Post suggestion
        </button>
      </form>
    </>
  );
}
export function Profile({ ctx: { s, run, edit } }: { ctx: Context }) {
  const { candidate, degree, owner, home, projects } = s.bio;
  const p = s.profile,
    isOwner = s.me.email === owner;
  function input(k: keyof typeof p, label: string, type = "text") {
    return (
      <label>
        {label}
        <input name={k} type={type} defaultValue={String(p[k])} />
      </label>
    );
  }
  return (
    <div className="cols">
      <section className="card">
        <h2>{candidate}</h2>
        <p>
          {degree}
          <br />
          {owner} · {home}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            run("profile", {
              ...p,
              ...Object.fromEntries(f),
              ...(isOwner
                ? { ai: f.has("ai"), verified: f.has("verified") }
                : {}),
            });
          }}
        >
          {input("phone", "Phone")}
          {input("linkedin", "LinkedIn", "url")}
          {input("portfolio", "Approved work samples URL", "url")}
          {input("availability", "Availability")}
          {input("relocation", "Relocation preferences")}
          {input("salary", "Salary expectations")}
          <label>
            Additional verified résumé facts
            <textarea name="notes" defaultValue={p.notes} />
          </label>
          <h3>Temporary Graduate visa · 485</h3>
          <p>
            Future sponsorship required. Only the candidate can verify
            conditions through{" "}
            <Out href="https://immi.homeaffairs.gov.au/visas/already-have-a-visa/check-visa-details-and-conditions/overview">
              VEVO
            </Out>
            .
          </p>
          {isOwner ? (
            <>
              {input("rights", "Current work conditions")}
              {input("expiry", "Visa expiry", "date")}
              <label className="row">
                <input
                  type="checkbox"
                  name="verified"
                  defaultChecked={p.verified}
                />
                I have verified the above conditions
              </label>
              <label className="row">
                <input type="checkbox" name="ai" defaultChecked={p.ai} />
                Allow Cloudflare Workers AI to process my name, project examples
                and vacancy details for application drafting
              </label>
            </>
          ) : (
            <p>
              {p.verified
                ? "Confirmed through " + fmt(p.expiry)
                : "Awaiting candidate verification"}
            </p>
          )}
          {edit && <button className="primary">Save profile</button>}
        </form>
      </section>
      <div className="stack">
        <section className="card">
          <h3>Master résumés</h3>
          {tracks.map((x, i) => (
            <div className="split account" key={x}>
              <b>{x}</b>
              <Downloads
                href={
                  "/api/document?track=" + i + (s.practice ? "&practice" : "")
                }
              />
            </div>
          ))}
        </section>
        <section className="card">
          <h3>Project portfolio</h3>
          {projects.map((x) => (
            <details key={x.name}>
              <summary>{x.name}</summary>
              <p>{x.date}</p>
              <p>{x.text}</p>
            </details>
          ))}
          <Downloads
            href={
              "/api/document?kind=projects" + (s.practice ? "&practice" : "")
            }
          />
        </section>
      </div>
    </div>
  );
}
export function Setup({ ctx: { s, run } }: { ctx: Context }) {
  const { owner, admin } = s.bio;
  const plan = s.discovery;
  const [checking, setChecking] = useState(false);
  const [verified, setVerified] = useState(false);
  return (
    <div className="cards">
      <section className="card">
        <h3>Daily discovery</h3>
        <b>
          {s.practice
            ? "Practice mode"
            : !plan
              ? "Waiting for schedule"
              : hasEnded(plan)
                ? "Automatic scans paused"
                : "Daily at 6 am · Melbourne time"}
        </b>
        {plan && (
          <p>
            {fmt(plan.start)} – {fmt(plan.end)} · 31 mornings
            {hasEnded(plan)
              ? ". Manual scans are still available."
              : ". Automatic scans pause after the last morning."}
          </p>
        )}
        <p>
          Target {dailyTarget} new Australian town planning roles each day.
          Sponsorship offers rank first.
        </p>
        <b>
          {Date.now() - (s.heartbeat || 0) < (s.shared ? 35 * 60000 : 60000)
            ? s.shared
              ? "Local worker checked in"
              : "Worker online"
            : "Waiting for worker"}
        </b>
        {s.shared && (
          <p>
            Scheduled scans run on the local computer. Allow up to 30 minutes
            for a manual scan to start.
          </p>
        )}
        <p>
          Google Search via SerpApi · {s.serp ? "Configured" : "Key missing"}
          {s.serp && plan && (
            <>
              <br />
              {dailyQueries} searches per morning · {plan.used}/
              {campaignQueries} scheduled searches used
            </>
          )}
        </p>
        <p>
          Brave Search · {s.brave ? "Connected" : "Key missing"} ·{" "}
          {s.usage.search}/25 daily searches
        </p>
        <p>
          Workers AI · {s.cloud ? "Configured" : "Local templates"} ·{" "}
          {s.usage.ai} calls today
        </p>
      </section>
      <section className="card">
        <h3>Application email</h3>
        <p>
          {owner} ·{" "}
          {s.mail
            ? "Connected via " + s.mailProvider
            : s.revoking
              ? "Disconnection pending"
              : s.mailProvider
                ? "Check server configuration"
                : "Disconnected"}
        </p>
        <b>
          Nylas ·{" "}
          {verified
            ? "Setup verified"
            : s.nylasReady
              ? "Configured"
              : "Setup required"}
        </b>
        {!s.practice && [admin, owner].includes(s.me.email) && s.nylasReady && (
          <p>
            <button
              disabled={checking}
              onClick={async () => {
                setChecking(true);
                setVerified(await run("checkNylas"));
                setChecking(false);
              }}
            >
              {checking ? "Checking…" : "Check Nylas setup"}
            </button>
          </p>
        )}
        {s.preview && (
          <p>
            Preview cannot connect a mailbox or send emails. The candidate
            connects Outlook in the live workspace after signing in with
            Microsoft.
          </p>
        )}
        {!s.microsoftReady && !s.practice && (
          <p>Microsoft sign-in needs a client ID and secret on the server.</p>
        )}
        <p>
          {s.live
            ? "Every message requires separate approval and confirmation."
            : "Sending is off. Live mode requires a seven-day trial, server opt-in, verified work rights and candidate consent."}
        </p>
        {s.me.email === owner &&
          !s.practice &&
          !s.preview &&
          (s.mailProvider ? (
            <button
              onClick={() => {
                if (
                  confirm(
                    "Disconnect Outlook and clear outstanding approvals? A Nylas connection will also be revoked in Nylas.",
                  )
                )
                  void run("disconnect", true);
              }}
            >
              {s.revoking ? "Retry disconnect" : "Disconnect"}
            </button>
          ) : (
            <>
              {s.nylasReady && (
                <>
                  <p>
                    Nylas requests Microsoft permission to read, modify and send
                    mail. Fieldwork uses it to verify the mailbox and send
                    approved documents. Choose only the candidate’s Outlook
                    account.
                  </p>
                  <a className="btn primary" href="/api/nylas/start">
                    Connect Outlook via Nylas
                  </a>
                </>
              )}
              {s.microsoftReady && (
                <p>
                  <a className="btn" href="/api/auth/microsoft?mail=1">
                    Connect directly via Microsoft
                  </a>
                </p>
              )}
            </>
          ))}
      </section>
      <section className="card">
        <h3>Scan history</h3>
        {s.scanStats && (
          <details>
            <summary>Latest scan breakdown</summary>
            {Object.entries(s.scanStats).map(([label, count]) => (
              <p key={label}>
                {label} · <b>{count}</b>
              </p>
            ))}
          </details>
        )}
        {s.runs.slice(0, 8).map((x) => (
          <p key={x}>{x}</p>
        ))}
      </section>
      <section className="card">
        <h3>Portal assistant</h3>
        <p>
          Load the extension folder in Chrome or Edge. Copy prefill from an
          application’s Review tab, then paste into the extension on the
          matching host. Review all answers and submit yourself.
        </p>
      </section>
    </div>
  );
}
function calendar(e: EventItem) {
  const t = e.time.match(/^(\d+):(\d+)\s*(am|pm)?/i);
  const time = t
    ? "T" +
      String(
        t[3] ? (Number(t[1]) % 12) + (/pm/i.test(t[3]) ? 12 : 0) : Number(t[1]),
      ).padStart(2, "0") +
      t[2] +
      "00"
    : "";
  const escape = (s: string) =>
    s.replace(/[\\;,]/g, (c) => "\\" + c).replace(/\r?\n/g, "\\n");
  return (
    "data:text/calendar;charset=utf-8," +
    encodeURIComponent(
      [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Fieldwork//Events//EN",
        "BEGIN:VEVENT",
        "UID:" + escape(e.url),
        "DTSTAMP:" +
          new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) +
          "Z",
        "DTSTART" +
          (time ? ";TZID=Australia/Melbourne" : ";VALUE=DATE") +
          ":" +
          e.date.replaceAll("-", "") +
          time,
        "SUMMARY:" + escape(e.title),
        "LOCATION:" + escape(e.place),
        "URL:" + escape(e.url),
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\r\n"),
    )
  );
}
export function Network({ ctx: { s, edit, show, run } }: { ctx: Context }) {
  const { candidate } = s.bio;
  const [tab, T] = useState("Events"),
    [km, K] = useState(50),
    [online, O] = useState(true);
  const events = s.events
    .filter(
      (e) =>
        (tab === "Saved" ? e.saved : e.date >= today()) &&
        (online || !/online/i.test(e.place)) &&
        (e.km == null || e.km <= km),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  return (
    <>
      <div className="split">
        <Tabs items={["Events", "Saved", "Contacts"]} set={T} value={tab} />
        {edit && (
          <button
            onClick={() =>
              show(tab === "Contacts" ? "Add contact" : "Add event")
            }
          >
            <Plus />
            {tab === "Contacts" ? "Contact" : "Event"}
          </button>
        )}
      </div>
      {tab === "Contacts" ? (
        <div className="cards">
          {s.contacts.length ? (
            s.contacts.map((c, i) => (
              <section className="card" key={i}>
                <h3>
                  {c.name} · {c.company}
                </h3>
                <p>
                  {c.stage} · {c.next ? fmt(c.next) : "No reminder"}
                </p>
                <p>{c.notes}</p>
                <details>
                  <summary>Follow-up draft</summary>
                  <p>
                    Hello {c.name}, I enjoyed learning about {c.company}. Could
                    I ask what you look for in a graduate joining your planning
                    team? Kind regards, {candidate}
                  </p>
                </details>
                {edit && (
                  <select
                    defaultValue={c.stage}
                    onChange={(e) =>
                      run("contact", { ...c, stage: e.target.value })
                    }
                  >
                    {[
                      "Identified",
                      "Introduced",
                      "Connected",
                      "Conversation",
                      "Referral",
                      "Application",
                      "Interview",
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                )}
              </section>
            ))
          ) : (
            <Empty
              title="Build your network"
              text="Save people you meet and track introductions, referrals and next steps."
            />
          )}
        </div>
      ) : (
        <>
          <div className="toolbar">
            <label className="row">
              Radius for known distances
              <select value={km} onChange={(e) => K(+e.target.value)}>
                {[10, 25, 50, 100].map((x) => (
                  <option value={x} key={x}>
                    {x} km
                  </option>
                ))}
              </select>
            </label>
            <label className="row">
              <input
                type="checkbox"
                checked={online}
                onChange={(e) => O(e.target.checked)}
              />
              Include online
            </label>
          </div>
          <div className="cards">
            {events.map((e) => (
              <section className="card" key={e.url}>
                <div className="row">
                  <DateBox date={e.date} />
                  <h3>{e.title}</h3>
                </div>
                <p>
                  {e.place} · {e.time} · {e.cost || "Check ticket price"}
                </p>
                <p>{e.info}</p>
                <div className="toolbar">
                  <Out href={e.url}>Register</Out>
                  <a href={calendar(e)} download="event.ics">
                    Calendar
                  </a>
                  {edit && (
                    <>
                      <button onClick={() => run("rsvp", null, e.url)}>
                        {e.saved ? "Unsave" : "Save"}
                      </button>
                      <button onClick={() => run("attend", null, e.url)}>
                        {e.attended ? "Attended ✓" : "Mark attended"}
                      </button>
                    </>
                  )}
                </div>
                <details>
                  <summary>Prepare for this event</summary>
                  <p>
                    I’m {candidate}, a planning graduate interested in how
                    planning policy translates into local projects. I’d love to
                    hear about your work related to {e.title}.
                  </p>
                  {[
                    "What local project has shaped your approach?",
                    "How do graduates contribute in the first six months?",
                    "What makes a planning portfolio useful?",
                    "Which planning controls come up most often?",
                    "Could I follow up after the event?",
                  ].map((x) => (
                    <p key={x}>{x}</p>
                  ))}
                  <p>
                    Employers mentioned ·{" "}
                    {s.watch
                      .filter((w) => (e.title + e.info).includes(w.name))
                      .map((w) => w.name)
                      .join(", ") || "Check the organiser’s programme"}
                  </p>
                </details>
              </section>
            ))}
            {!events.length && (
              <Empty
                title="No matching events"
                text="Try widening your filters or add a local event."
              />
            )}
          </div>
        </>
      )}
    </>
  );
}
export function Insights({ s }: { s: ClientState }) {
  const [field, F] = useState("Track");
  const sent = s.jobs.filter(
    (j) => j.sent && j.stage !== "Check receipt" && j.stage !== "Sending",
  );
  const mature = sent.filter((j) => j.sent! <= later(-28));
  const group = (j: Job) =>
    ({
      Track: j.track,
      Employer: j.company,
      Location: j.location,
      Referral: j.referral ? "Referral" : "Direct",
      Source: new URL(j.url).hostname,
      Portfolio: j.docs.includePortfolio ? "Included" : "Without portfolio",
      Timing: j.sent === j.found ? "Same day" : "Later",
      Letter: j.generated ? "AI-assisted" : "Profile-based",
      Role: j.title,
      Sponsorship: sponsorLabels[sponsorStatus(j)],
      Revision: "v" + j.revision,
    })[field] || "";
  const rate = (list: Job[]) =>
    list.length
      ? Math.round((list.filter((j) => j.interview).length / list.length) * 100)
      : 0;
  return (
    <section className="card">
      <h2>
        {sent.filter((j) => j.interview).length} interviews from {sent.length}{" "}
        applications
      </h2>
      <p>
        {sent.filter((j) => j.response).length} responses ·{" "}
        {sent.filter((j) => j.stage === "Offer").length} offers
      </p>
      <h3>
        Interview conversion ·{" "}
        {mature.length ? rate(mature) + "%" : "Awaiting outcomes"}
      </h3>
      <p>
        Includes applications at least 28 days old. Review tracking statuses
        before drawing conclusions.
      </p>
      <select value={field} onChange={(e) => F(e.target.value)}>
        {[
          "Track",
          "Employer",
          "Location",
          "Referral",
          "Source",
          "Portfolio",
          "Timing",
          "Letter",
          "Role",
          "Sponsorship",
          "Revision",
        ].map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      {[...new Set(mature.map(group))].map((k) => {
        const a = mature.filter((j) => group(j) === k);
        return (
          <div className="account" key={k}>
            <b>
              {k} · {a.length} applications · {rate(a)}%
            </b>
            <progress max="100" value={rate(a)} />
          </div>
        );
      })}
      <h3>Weekly review</h3>
      <p>
        {sent.filter((j) => j.sent! >= later(-7)).length} submissions in the
        last week.{" "}
        {mature.length < 10
          ? "Keep recording feedback. There is too little data to recommend a strategy change."
          : rate(mature) < 10
            ? "Review repeated gaps and selection criteria in rejected applications."
            : "Compare successful examples before updating your master résumés."}
      </p>
      {[
        ...new Set(
          sent.filter((j) => j.stage === "Rejected").flatMap((j) => j.gaps),
        ),
      ].map((x) => (
        <p key={x}>{x}</p>
      ))}
    </section>
  );
}
export function Panels({
  ctx: { s },
  open,
}: {
  ctx: Context;
  open: (id: string) => void;
}) {
  return (prefs.panels as { title: string; view?: string }[]).map(
    (panel, index) => {
      const jobs = s.jobs.filter((j) => inPanel(j, index));
      const companies = new Map<string, number>();
      if (panel.view === "companies")
        for (const j of jobs)
          companies.set(j.company, (companies.get(j.company) || 0) + 1);
      return (
        <section className="card" key={index}>
          <h3>{panel.title}</h3>
          {panel.view === "count" ? (
            <div className="metric">
              <strong>{jobs.length}</strong>
              {jobs.length === 1 ? "role" : "roles"}
            </div>
          ) : !jobs.length ? (
            <p>No matching roles yet.</p>
          ) : panel.view === "companies" ? (
            [...companies]
              .sort((a, b) => b[1] - a[1])
              .map(([name, count]) => (
                <div key={name} className="split">
                  <span>{name}</span>
                  <b>{count}</b>
                </div>
              ))
          ) : (
            jobs.map((j) => (
              <button key={j.id} className="line" onClick={() => open(j.id)}>
                {j.title} · {j.company}
              </button>
            ))
          )}
        </section>
      );
    },
  );
}
