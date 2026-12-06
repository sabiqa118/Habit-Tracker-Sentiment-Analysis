import { redirect } from "next/navigation";
import Dashboard from "@/components/Dashboard";
import { getViewer } from "@/lib/auth";
import { refreshDemoDates } from "@/lib/demo";

export const dynamic = "force-dynamic";

export default async function Home() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (viewer.mode === "demo") {
    // Keeping the demo dates fresh is nice to have; never let it take the page down.
    await refreshDemoDates(viewer.userId).catch((err) => console.error("refreshDemoDates failed:", err));
  }
  return (
    <main className="app">
      <Dashboard viewer={{ mode: viewer.mode, email: viewer.email, canWrite: viewer.canWrite }} />
    </main>
  );
}
