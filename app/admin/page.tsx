import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { AdminStats } from "@/components/AdminStats/AdminStats";
import { CarbonLinkButton } from "@/components/CarbonLinkButton/CarbonLinkButton";
import { AdminEventEditor } from "@/components/AdminEventEditor/AdminEventEditor";

export default async function AdminPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "ROLE_ADMIN") redirect("/");
  return (
    <div className="shell page">
      <div className="page-title">
        <span className="eyebrow">Rendszeradminisztráció</span>
        <h1>Áttekintés</h1>
        <p>Tárolási diagnosztika és az események, előadói jelentkezések kezelése.</p>
        <div className="inline-actions">
          <CarbonLinkButton href="/admin/events/new">+ Új esemény</CarbonLinkButton>
          <CarbonLinkButton href="/admin/applications" kind="tertiary">
            Jelentkezések kezelése
          </CarbonLinkButton>
          <AdminEventEditor />
        </div>
      </div>
      <AdminStats />
    </div>
  );
}
