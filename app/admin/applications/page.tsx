import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { Heading } from "@carbon/react";
import { AdminApplicationReview } from "@/components/AdminApplicationReview/AdminApplicationReview";

export default async function AdminApplicationsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "ROLE_ADMIN") redirect("/");
  return (
    <div className="shell page">
      <div className="page-title">
        <span className="eyebrow">Admin · előadók</span>
        <Heading>Jelentkezések</Heading>
        <p>Nézd át az előadói jelentkezéseket és a technikai ridereket.</p>
      </div>
      <AdminApplicationReview />
    </div>
  );
}
