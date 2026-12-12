"use client";
import styles from "./EventList.module.scss";
import { useEffect, useState } from "react";
import { EventCard, type EventCardData } from "@/components/EventCard/EventCard";
import { responseError, useApi } from "@/app/providers";
import { InlineLoading } from "@carbon/react";
import { ApiNotification } from "@/components/ApiNotification/ApiNotification";

export function EventList({
  limit,
  upcomingOnly = false,
}: {
  limit?: number;
  upcomingOnly?: boolean;
}) {
  const { request } = useApi();
  const [events, setEvents] = useState<EventCardData[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (limit !== undefined) params.set("limit", String(limit));
    if (upcomingOnly) params.set("upcomingOnly", "true");
    const queryString = params.toString();
    request(`/api/v1/events${queryString ? `?${queryString}` : ""}`)
      .then(async (response) => {
        if (!response.ok) throw new Error(await responseError(response));
        const body = await response.json();
        if (active) setEvents(body.events || []);
      })
      .catch((reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason.message : "Események nem tölthetők be.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [limit, request, upcomingOnly]);

  if (loading)
    return (
      <div className={styles.loading}>
        <InlineLoading description="Események betöltése" status="active" />
      </div>
    );
  if (error)
    return (
      <ApiNotification kind="error" title="Nem sikerült betölteni az eseményeket" message={error} />
    );
  if (!events.length)
    return (
      <div className={styles.empty}>
        <strong>Jelenleg nincs közelgő esemény.</strong>Hamarosan új koncertek érkeznek.
      </div>
    );
  return (
    <div className={styles.grid}>
      {events.map((event) => (
        <EventCard key={event.id} event={event} />
      ))}
    </div>
  );
}
