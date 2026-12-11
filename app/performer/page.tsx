import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { EventList } from "@/components/EventList/EventList";
import { Button, Heading, Section } from "@carbon/react";

export default async function PerformerPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "ROLE_PERFORMER") redirect("/");
  return (
    <div className="shell page">
      <div className="page-title">
        <span className="eyebrow">Előadói portál</span>
        <Heading>Találkozz a közönségeddel.</Heading>
        <p>Böngészd a nyitott eseményeket, küldd be a jelentkezésedet, és kövesd az elbírálást.</p>
        <Button href="/performer/applications" kind="tertiary">
          Jelentkezéseim
        </Button>
      </div>
      <Section as="div" className="section-head" level={2}>
        <div>
          <span className="eyebrow">Nyitott felhívások</span>
          <Heading>Jelentkezési lehetőségek</Heading>
        </div>
      </Section>
      <EventList />
    </div>
  );
}
