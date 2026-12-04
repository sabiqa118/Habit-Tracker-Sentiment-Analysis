import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { authEnabled } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  email: "That doesn't look like an email address. Check it and try again.",
  rate: "Too many sign-in links were requested. Wait a minute, then try again.",
  send: "The sign-in email couldn't be sent. Try again in a moment.",
  link: "That sign-in link has expired or was already used. Request a new one.",
};

// Decorative: two weeks of mood and one habit, echoing the ledger inside the app.
const PREVIEW_MOOD = [0.3, 0.5, -0.2, 0.1, 0.6, 0.4, -0.4, 0.2, 0.7, 0.5, 0.1, -0.1, 0.6, 0.45];
const PREVIEW_HABIT = [1, 1, 0, 0, 1, 1, 0, 1, 1, 1, 0, 0, 1, 1];

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!authEnabled()) redirect("/");
  const viewer = await getViewer();
  if (viewer?.mode === "user") redirect("/");

  const params = await searchParams;
  const sent = params.sent === "1";
  const error = params.error ? ERRORS[params.error] ?? ERRORS.send : null;

  return (
    <main className="app login">
      <header className="masthead">
        <span className="wordmark">MoodHabit</span>
      </header>

      <div className="login-body">
        <section className="login-copy">
          <h1>Write a few lines a day. See which habits actually help.</h1>
          <p className="muted">
            MoodHabit reads how each entry feels and lines it up with the habits you kept, so patterns show up
            on their own, and it tells you when a pattern could just be chance.
          </p>

          {sent ? (
            <div className="sent" role="status">
              <h2>Check your inbox</h2>
              <p>
                We sent you a sign-in link. Open it in this browser and you&apos;ll land straight in your journal.
                It works once and expires after an hour.
              </p>
              <a href="/login">Use a different email</a>
            </div>
          ) : (
            <form action="/auth/login" method="post" className="login-form">
              <label htmlFor="email">Email</label>
              <div className="login-row">
                <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" />
                <button type="submit" className="primary">Email me a sign-in link</button>
              </div>
              {error && <p className="login-error" role="alert">{error}</p>}
              <p className="muted small">No password. Your entries are private to your account.</p>
            </form>
          )}

          <form action="/auth/demo" method="post" className="demo-form">
            <button type="submit" className="quiet">Look around the demo first</button>
            <span className="muted small">Read-only, with 30 days of sample entries.</span>
          </form>
        </section>

        <figure className="login-preview" aria-hidden="true">
          <div className="pv-bars">
            {PREVIEW_MOOD.map((v, i) => (
              <span key={i} className={`pv-bar ${v >= 0.2 ? "pos" : v <= -0.2 ? "neg" : "neu"} ${v >= 0 ? "up" : "down"}`}
                style={{ "--h": Math.abs(v) } as React.CSSProperties} />
            ))}
          </div>
          <div className="pv-marks">
            {PREVIEW_HABIT.map((on, i) => <span key={i} className={on ? "mark on" : "mark"} />)}
          </div>
          <figcaption>
            <span>Workout</span>
            <strong className="pos">+0.34</strong>
          </figcaption>
        </figure>
      </div>
    </main>
  );
}
