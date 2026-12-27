"use client";
import { useState, useEffect } from "react";
import { Skyline, Logo } from "./skyline";
import { ArrowRight, LockKeyhole } from "lucide-react";
export default function SignIn({ local }: { local: boolean }) {
  const [error, set] = useState(false);
  async function enter(pass: string) {
    const r = await fetch("/api/auth/local", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pass }),
    });
    if (r.ok) location.replace("/");
    else set(true);
  }
  useEffect(() => {
    if (location.search) set(true);
    if (local && location.hash.startsWith("#key=")) {
      const pass = location.hash.slice(5);
      history.replaceState(null, "", "/");
      void enter(pass);
    }
  }, [local]);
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
        {local ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void enter(String(new FormData(e.currentTarget).get("key")));
            }}
          >
            <label>
              Local preview key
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
              Use the key from your local launcher. Email sending is off in
              preview.
            </p>
          </form>
        ) : (
          <>
            <a className="btn primary" href="/api/auth/google">
              Continue with Google
            </a>
            <a className="btn" href="/api/auth/microsoft">
              Continue with Microsoft
            </a>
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
