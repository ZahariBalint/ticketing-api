import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { AdminStats } from "@/components/AdminStats";
import Link from "next/link";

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
          <Link className="button" href="/admin/events/new">+ Új esemény</Link>
          <Link className="button secondary" href="/admin/applications">Jelentkezések kezelése</Link>
        </div>
      </div>
      <AdminStats />
    </div>
  );
}
