import { redirect } from "next/navigation";
import Dashboard from "@/components/Dashboard";
import { getViewer } from "@/lib/auth";
import { refreshDemoDates } from "@/lib/demo";

export const dynamic = "force-dynamic";

export default async function Home() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (viewer.mode === "demo") await refreshDemoDates(viewer.userId);
  return (
    <main className="app">
      <Dashboard viewer={{ mode: viewer.mode, email: viewer.email, canWrite: viewer.canWrite }} />
    </main>
  );
}
