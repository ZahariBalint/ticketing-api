import { Button } from "@carbon/react";
import { EventList } from "@/components/EventList/EventList";
import { CarbonLinkButton } from "@/components/CarbonLinkButton/CarbonLinkButton";

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="shell">
          <div className="hero-copy">
            <span className="eyebrow">Jó helyen vagy, ha élő zenére vágysz</span>
            <h1>
              Találd meg a <span>következő</span> nagy estéd.
            </h1>
            <p>
              Koncertek, fesztiválok, felejthetetlen pillanatok. Fedezd fel a közelgő eseményeket,
              és foglald le a helyed néhány kattintással.
            </p>
            <div className="hero-actions">
              <Button href="#events" kind="primary">
                Események felfedezése
              </Button>
              <CarbonLinkButton href="/register" kind="tertiary">
                Csatlakozom
              </CarbonLinkButton>
            </div>
          </div>
        </div>
      </section>
      <section className="section shell" id="events">
        <div className="section-head">
          <div>
            <span className="eyebrow">A naptárad új kedvencei</span>
            <h2>Közelgő események</h2>
          </div>
          <p>Fedezd fel, mi történik a színpadokon.</p>
        </div>
        <EventList />
      </section>
    </>
  );
}
