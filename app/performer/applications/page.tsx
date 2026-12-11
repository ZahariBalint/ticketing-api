import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { Heading } from "@carbon/react";
import { PerformerApplications } from "@/components/PerformerApplications/PerformerApplications";

export default async function PerformerApplicationsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "ROLE_PERFORMER") redirect("/");
  return (
    <div className="shell page">
      <div className="page-title">
        <span className="eyebrow">Előadói portál</span>
        <Heading>Jelentkezéseim</Heading>
        <p>Kövesd a jelentkezéseid státuszát.</p>
      </div>
      <PerformerApplications />
    </div>
  );
}
