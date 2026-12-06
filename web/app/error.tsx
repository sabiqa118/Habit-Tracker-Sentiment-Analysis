"use client";

// Shown instead of a blank "Application error" page when something fails on the server.
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="app">
      <header className="masthead">
        <span className="wordmark">MoodHabit</span>
      </header>
      <section className="error-page">
        <h1>Something went wrong on our side.</h1>
        <p className="muted">
          Your entries are safe. This is usually a short connection problem between the app and its database.
          Try again in a moment.
        </p>
        <div className="error-actions">
          <button type="button" className="primary" onClick={reset}>Try again</button>
          <a href="/login" className="quiet button-link">Back to sign-in</a>
        </div>
        {error.digest && <p className="muted small">Reference: {error.digest}</p>}
      </section>
    </main>
  );
}
