import Dashboard from "@/components/Dashboard";

export default function Home() {
  return (
    <main>
      <header className="top">
        <h1>MoodHabit</h1>
        <p className="muted">A habit journal that learns which habits actually improve your mood.</p>
      </header>
      <Dashboard />
    </main>
  );
}
