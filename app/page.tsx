import { Button, Heading, Section, Stack } from "@carbon/react";
import { EventList } from "@/components/EventList/EventList";
import { CarbonLinkButton } from "@/components/CarbonLinkButton/CarbonLinkButton";

export default function HomePage() {
  return (
    <>
      <Section className="hero" level={1}>
        <div className="shell">
          <div className="hero-copy">
            <span className="eyebrow">Jó helyen vagy, ha élő zenére vágysz</span>
            <Heading>
              Találd meg a <span>következő</span> nagy estéd.
            </Heading>
            <p>
              Koncertek, fesztiválok, felejthetetlen pillanatok. Fedezd fel a közelgő eseményeket,
              és foglald le a helyed néhány kattintással.
            </p>
            <Stack className="hero-actions" orientation="horizontal" gap={4}>
              <Button href="/events" kind="primary">
                Események felfedezése
              </Button>
              <CarbonLinkButton href="/register" kind="tertiary">
                Csatlakozom
              </CarbonLinkButton>
            </Stack>
          </div>
        </div>
      </Section>
      <Section className="section shell" id="events">
        <Stack className="section-head" orientation="horizontal" gap={5}>
          <div>
            <span className="eyebrow">A naptárad új kedvencei</span>
            <Heading>Közelgő események</Heading>
          </div>
          <p>Fedezd fel, mi történik a színpadokon.</p>
        </Stack>
        <EventList limit={3} upcomingOnly />
      </Section>
    </>
  );
}
