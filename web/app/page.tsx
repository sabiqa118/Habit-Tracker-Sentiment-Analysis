import { redirect } from "next/navigation";
import Dashboard from "@/components/Dashboard";
import { getViewer } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  return (
    <main className="app">
      <Dashboard viewer={{ mode: viewer.mode, email: viewer.email, canWrite: viewer.canWrite }} />
    </main>
  );
}
