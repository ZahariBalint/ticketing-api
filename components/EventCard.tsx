import Link from "next/link";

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
    <Link className="event-card" href={`/events/${event.id}`}>
      <div className="event-art">
        <span className="event-date">
          {Number.isNaN(date.getTime()) ? "Hamarosan" : date.toLocaleDateString("hu-HU", { month: "short", day: "numeric", year: "numeric" })}
        </span>
      </div>
      <div className="event-card-body">
        <h3>{event.title}</h3>
        <div className="event-meta"><span>⌖</span>{event.location}</div>
        <div className="card-foot">
          <span className="price">{firstPrice === undefined ? "Jegyek hamarosan" : `Jegyek ${Number(firstPrice).toLocaleString("hu-HU")} Ft-tól`}</span>
          <span className="muted" aria-hidden="true">↗</span>
        </div>
      </div>
    </Link>
  );
}
