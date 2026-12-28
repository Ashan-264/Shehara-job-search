"use client";
import { useState, useEffect } from "react";
import { Skyline, Logo } from "./skyline";
import { ArrowRight, LockKeyhole } from "lucide-react";
export default function SignIn({
  local,
  adminKey,
  google,
  microsoft,
}: {
  local: boolean;
  adminKey: boolean;
  google: boolean;
  microsoft: boolean;
}) {
  const [error, set] = useState(false);
  async function enter(pass: string) {
    const r = await fetch(local ? "/api/auth/local" : "/api/auth/admin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pass }),
    });
    if (r.ok) location.replace("/");
    else set(true);
  }
  useEffect(() => {
    if (location.search) set(true);
    if ((local || adminKey) && location.hash.startsWith("#key=")) {
      const pass = location.hash.slice(5);
      history.replaceState(null, "", "/");
      void enter(pass);
    }
  }, [local, adminKey]);
  return (
    <main className="login">
      <section>
        <Logo />
        <div>
          <small>PLANNING CAREERS</small>
          <h1>
            Find your next
            <br />
            place to grow.
          </h1>
        </div>
        <Skyline />
      </section>
      <article>
        <LockKeyhole size={25} />
        <h2>Welcome back</h2>
        <p>Sign in to your private careers workspace.</p>
        {(local || adminKey) && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void enter(String(new FormData(e.currentTarget).get("key")));
            }}
          >
            <label>
              {local ? "Local preview key" : "Administrator access key"}
              <input
                required
                type="password"
                name="key"
                autoComplete="current-password"
              />
            </label>
            <button className="primary">
              Open workspace <ArrowRight />
            </button>
            <p>
              {local
                ? "Use the key from your local launcher. Email sending is off in preview."
                : "Use your private Fieldwork key to open the shared workspace."}
            </p>
          </form>
        )}
        {!local && (
          <>
            {google && (
              <a className="btn primary" href="/api/auth/google">
                Continue with Google
              </a>
            )}
            {microsoft && (
              <a className="btn" href="/api/auth/microsoft">
                Continue with Microsoft
              </a>
            )}
            {!adminKey && !google && !microsoft && (
              <p>This deployment has no sign-in method configured.</p>
            )}
          </>
        )}
        {error && (
          <p className="warn">
            Sign-in failed. Check your account or access key.
          </p>
        )}
      </article>
    </main>
  );
}
