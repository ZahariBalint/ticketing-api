import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { EventList } from "@/components/EventList/EventList";
import { Button } from "@carbon/react";

export default async function PerformerPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "ROLE_PERFORMER") redirect("/");
  return (
    <div className="shell page">
      <div className="page-title">
        <span className="eyebrow">Előadói portál</span>
        <h1>Találkozz a közönségeddel.</h1>
        <p>Böngészd a nyitott eseményeket, küldd be a jelentkezésedet, és kövesd az elbírálást.</p>
        <Button href="/performer/applications" kind="tertiary">
          Jelentkezéseim
        </Button>
      </div>
      <div className="section-head">
        <div>
          <span className="eyebrow">Nyitott felhívások</span>
          <h2>Jelentkezési lehetőségek</h2>
        </div>
      </div>
      <EventList />
    </div>
  );
}
