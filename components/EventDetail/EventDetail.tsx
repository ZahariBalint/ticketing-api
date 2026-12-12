"use client";
import styles from "./EventDetail.module.scss";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useApi, responseError } from "@/app/providers";
import { HateoasInspector } from "@/components/HateoasInspector/HateoasInspector";
import { TicketSelector } from "@/components/TicketSelector/TicketSelector";
import { PerformerApplyForm } from "@/components/PerformerApplyForm/PerformerApplyForm";
import { ReviewsPanel } from "@/components/ReviewsPanel/ReviewsPanel";
import { Calendar, Location } from "@carbon/icons-react";
import { Column, Grid, Heading, InlineLoading, Section, Stack, Tag } from "@carbon/react";

interface EventData {
  id: number;
  title: string;
  location: string;
  startTime: string;
  endTime: string;
  status: string;
  description?: string;
  ticketTypes: { id: number; name: string; price: string | number; availableQuantity: number }[];
  _links: Record<string, { href: string; method?: string }>;
}

export function EventDetail({ id }: { id: string }) {
  const { request } = useApi();
  const { data: session } = useSession();
  const [event, setEvent] = useState<EventData | null>(null);
  const [error, setError] = useState("");
  const [raw, setRaw] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    request(`/api/v1/events/${id}`)
      .then(async (response) => {
        if (!response.ok) throw new Error(await responseError(response));
        const body = await response.json();
        if (active) {
          setEvent(body);
          setRaw(body);
        }
      })
      .catch((reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason.message : "Az esemény nem tölthető be.");
      });
    return () => {
      active = false;
    };
  }, [id, request]);

  if (error)
    return (
      <div className="shell page">
        <div className={styles.error}>{error}</div>
      </div>
    );
  if (!event)
    return (
      <div className="shell page loading">
        <InlineLoading description="Esemény betöltése" status="active" />
      </div>
    );
  const date = new Date(event.startTime);

  return (
    <div className="shell page">
      <div className={styles.pageTitle}>
        <span className={styles.eyebrow}>
          <Location size={16} /> {event.location}
        </span>
        <Heading>{event.title}</Heading>
        <Stack as="p" className={styles.eventMeta} orientation="horizontal" gap="7px">
          <Calendar size={16} />{" "}
          {date.toLocaleString("hu-HU", { dateStyle: "long", timeStyle: "short" })}
          <Tag type={event.status === "PUBLISHED" ? "green" : "warm-gray"} size="sm">
            {event.status}
          </Tag>
        </Stack>
      </div>
      <Grid className={styles.detailLayout}>
        <Column sm={4} md={8} lg={12} xlg={12} max={12} className={styles.detailColumn}>
          <Stack gap={6}>
            <Section className={styles.panel}>
              <span className={styles.eyebrow}>Az eseményről</span>
              <Heading style={{ marginTop: 10 }}>Egy este, ami sokáig veled marad.</Heading>
              <p className={styles.muted} style={{ lineHeight: 1.8 }}>
                {event.description ||
                  (event.status === "COMPLETED"
                    ? "Ez az esemény már lezárult."
                    : "Készülj fel egy különleges élményre. Válaszd ki a jegyedet, és foglald le a helyed még ma.")}
              </p>
              <Stack className={styles.reservationLine} orientation="horizontal" gap={5}>
                <span className={styles.muted}>Helyszín</span>
                <strong>{event.location}</strong>
              </Stack>
              <Stack className={styles.reservationLine} orientation="horizontal" gap={5}>
                <span className={styles.muted}>Kezdés</span>
                <strong>
                  {date.toLocaleString("hu-HU", { dateStyle: "medium", timeStyle: "short" })}
                </strong>
              </Stack>
            </Section>
            {session?.user?.role === "ROLE_ADMIN" && <HateoasInspector data={raw} />}
            {event.status === "COMPLETED" && (
              <ReviewsPanel
                eventId={id}
                canReview={
                  session?.user?.role === "ROLE_USER" || session?.user?.role === "ROLE_PERFORMER"
                }
              />
            )}
          </Stack>
        </Column>
        <Column sm={4} md={8} lg={4} xlg={4} max={4} className={styles.bookingColumn}>
          {event.status === "COMPLETED" ? (
            <Section className={styles.panel}>
              <span className={styles.eyebrow}>Lezárult esemény</span>
              <Heading style={{ marginTop: 9 }}>Az esemény már véget ért</Heading>
              <p className={styles.muted}>Erre az eseményre már nem foglalhatók jegyek.</p>
            </Section>
          ) : session?.user?.role === "ROLE_PERFORMER" ? (
            <PerformerApplyForm eventId={id} />
          ) : (
            <Section className={styles.panel}>
              <span className={styles.eyebrow}>Jegyek</span>
              <Heading style={{ marginTop: 9 }}>Biztosítsd a helyed</Heading>
              {session?.user?.role === "ROLE_USER" ? (
                <TicketSelector ticketTypes={event.ticketTypes} />
              ) : (
                <div className={styles.notice}>
                  <Link className={styles.textLink} href="/login">
                    Jelentkezz be
                  </Link>{" "}
                  jegyfoglaláshoz.
                </div>
              )}
            </Section>
          )}
        </Column>
      </Grid>
    </div>
  );
}
