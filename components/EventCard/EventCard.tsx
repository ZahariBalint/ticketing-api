import { ArrowRight, Location } from "@carbon/icons-react";
import { ClickableTile, Tag } from "@carbon/react";
import Image from "next/image";
import styles from "./EventCard.module.scss";

export interface EventCardData {
  id: number | string;
  title: string;
  location: string;
  startTime: string;
  imageUrl?: string | null;
  imageAlt?: string | null;
  imageAuthor?: string | null;
  imageAuthorUrl?: string | null;
  imagePageUrl?: string | null;
  ticketTypes?: { price: number | string; availableQuantity: number }[];
}

export function EventCard({ event }: { event: EventCardData }) {
  const firstPrice = event.ticketTypes?.[0]?.price;
  const date = new Date(event.startTime);
  return (
    <article className={styles.eventCard}>
      <ClickableTile className={styles.eventTile} href={`/events/${event.id}`}>
        <div className={styles.eventArt}>
          {event.imageUrl && (
            <Image
              className={styles.eventImage}
              src={event.imageUrl}
              alt={event.imageAlt || event.title}
              fill
              sizes="(max-width: 672px) 100vw, (max-width: 1056px) 50vw, 33vw"
            />
          )}
          <Tag className={styles.eventDate} size="sm" type="high-contrast">
            {Number.isNaN(date.getTime())
              ? "Hamarosan"
              : date.toLocaleDateString("hu-HU", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
          </Tag>
        </div>
        <div className={styles.eventCardBody}>
          <h3>{event.title}</h3>
          <div className={styles.eventMeta}>
            <Location size={16} />
            {event.location}
          </div>
          <div className={styles.cardFoot}>
            <span className={styles.price}>
              {firstPrice === undefined
                ? "Jegyek hamarosan"
                : `Jegyek ${Number(firstPrice).toLocaleString("hu-HU")} Ft-tól`}
            </span>
            <ArrowRight size={16} />
          </div>
        </div>
      </ClickableTile>
      {event.imageAuthor && event.imageAuthorUrl && event.imagePageUrl && (
        <p className={styles.imageCredit}>
          Fotó:{" "}
          <a href={event.imageAuthorUrl} target="_blank" rel="noreferrer">
            {event.imageAuthor}
          </a>{" "}
          /{" "}
          <a href={event.imagePageUrl} target="_blank" rel="noreferrer">
            Unsplash
          </a>
        </p>
      )}
    </article>
  );
}
