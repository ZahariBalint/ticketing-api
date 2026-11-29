import { ArrowRight, Location } from "@carbon/icons-react";
import { ClickableTile, Tag } from "@carbon/react";
import "./EventCard.module.scss";

export interface EventCardData {
  id: number | string;
  title: string;
  location: string;
  startTime: string;
  ticketTypes?: { price: number | string; availableQuantity: number }[];
}

export function EventCard({ event }: { event: EventCardData }) {
  const firstPrice = event.ticketTypes?.[0]?.price;
  const date = new Date(event.startTime);
  return (
    <ClickableTile className="event-card" href={`/events/${event.id}`}>
      <div className="event-art">
        <Tag className="event-date" size="sm" type="high-contrast">
          {Number.isNaN(date.getTime()) ? "Hamarosan" : date.toLocaleDateString("hu-HU", { month: "short", day: "numeric", year: "numeric" })}
        </Tag>
      </div>
      <div className="event-card-body">
        <h3>{event.title}</h3>
        <div className="event-meta"><Location size={16} />{event.location}</div>
        <div className="card-foot">
          <span className="price">{firstPrice === undefined ? "Jegyek hamarosan" : `Jegyek ${Number(firstPrice).toLocaleString("hu-HU")} Ft-tól`}</span>
          <ArrowRight size={16} />
        </div>
      </div>
    </ClickableTile>
  );
}
