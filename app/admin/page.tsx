import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { Heading, Stack } from "@carbon/react";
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
        <Heading>Áttekintés</Heading>
        <p>Tárolási diagnosztika és az események, előadói jelentkezések kezelése.</p>
        <Stack className="inline-actions" orientation="horizontal" gap={3}>
          <CarbonLinkButton href="/admin/events/new">+ Új esemény</CarbonLinkButton>
          <CarbonLinkButton href="/admin/applications" kind="tertiary">
            Jelentkezések kezelése
          </CarbonLinkButton>
          <AdminEventEditor />
        </Stack>
      </div>
      <AdminStats />
    </div>
  );
}
