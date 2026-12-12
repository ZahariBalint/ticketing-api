import { Heading } from "@carbon/react";
import { EventCatalog } from "@/components/EventCatalog/EventCatalog";

export default function EventsPage() {
  return (
    <div className="shell page">
      <div className="page-title">
        <span className="eyebrow">Találd meg a következő élményt</span>
        <Heading>Összes esemény</Heading>
        <p>Szűrj dátum és helyszín szerint, vagy rendezd át az eseményeket igényed szerint.</p>
      </div>
      <EventCatalog />
    </div>
  );
}
