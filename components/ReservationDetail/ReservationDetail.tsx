"use client";
import styles from "./ReservationDetail.module.scss";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useApi, responseError } from "@/app/providers";
import { ReservationTimer } from "@/components/ReservationTimer/ReservationTimer";
import { Button, Heading, InlineNotification, InlineLoading, Section, Stack } from "@carbon/react";
import { ApiNotification } from "@/components/ApiNotification/ApiNotification";
import { StatusTag } from "@/components/StatusTag/StatusTag";

interface Reservation {
  id: number;
  eventId: number;
  status: string;
  ticketName: string;
  eventTitle: string;
  quantity: number;
  totalPrice: number | string;
  secondsRemaining: number;
}

export function ReservationDetail({ id }: { id: string }) {
  const { request, ready } = useApi();
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function downloadTicket() {
    setError("");
    try {
      const response = await request(`/api/v1/reservations/${id}/ticket`);
      if (!response.ok) throw new Error(await responseError(response));
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `ticket-${id}.json`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "A jegy letöltése nem sikerült.");
    }
  }

  const load = useCallback(async () => {
    const response = await request(`/api/v1/reservations/${id}`, { cache: "no-store" });
    if (!response.ok) throw new Error(await responseError(response));
    setReservation(await response.json());
  }, [id, request]);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    load().catch((reason: unknown) => {
      if (active)
        setError(reason instanceof Error ? reason.message : "A foglalás nem tölthető be.");
    });
    return () => {
      active = false;
    };
  }, [load, ready]);

  async function pay() {
    setBusy(true);
    setError("");
    try {
      const response = await request(`/api/v1/reservations/${id}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentMethod: "DEMO_CARD" }),
      });
      if (!response.ok) throw new Error(await responseError(response));
      setMessage("A demó fizetés sikeres. A jegyed letölthető.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "A fizetés nem sikerült.");
      try {
        await load();
      } catch (refreshError) {
        setError(
          `${reason instanceof Error ? reason.message : "A fizetés nem sikerült."} A foglalás állapotát sem sikerült frissíteni: ${refreshError instanceof Error ? refreshError.message : "ismeretlen hiba"}`,
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    setError("");
    try {
      const response = await request(`/api/v1/reservations/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await responseError(response));
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "A lemondás nem sikerült.");
    } finally {
      setBusy(false);
    }
  }

  if (error && !reservation)
    return (
      <div className="shell page">
        <ApiNotification kind="error" title="A foglalás nem érhető el" message={error} />
      </div>
    );
  if (!reservation)
    return (
      <div className="shell page loading">
        <InlineLoading description="Foglalás betöltése" status="active" />
      </div>
    );

  return (
    <div className="shell page">
      <div className={styles.pageTitle}>
        <span className={styles.eyebrow}>Foglalás #{reservation.id}</span>
        <Heading>
          {reservation.status === "CONFIRMED" ? "Ott találkozunk." : "A helyed félretettük."}
        </Heading>
        <p>
          {reservation.eventTitle} · {reservation.ticketName}
        </p>
      </div>
      <Section className={styles.panel}>
        <Stack className={styles.reservationLine} orientation="horizontal" gap={5}>
          <span className={styles.muted}>Állapot</span>
          <StatusTag status={reservation.status} />
        </Stack>
        <Stack className={styles.reservationLine} orientation="horizontal" gap={5}>
          <span className={styles.muted}>Jegy</span>
          <strong>
            {reservation.ticketName} · {reservation.quantity} db
          </strong>
        </Stack>
        <Stack className={styles.reservationLine} orientation="horizontal" gap={5}>
          <span className={styles.muted}>Fizetendő</span>
          <strong>{Number(reservation.totalPrice).toLocaleString("hu-HU")} Ft</strong>
        </Stack>
        {reservation.status === "PENDING" && (
          <Stack className={styles.reservationLine} orientation="horizontal" gap={5}>
            <span className={styles.muted}>Lejárat</span>
            <ReservationTimer seconds={reservation.secondsRemaining} />
          </Stack>
        )}
        <Stack
          className={styles.inlineActions}
          orientation="horizontal"
          gap={3}
          style={{ marginTop: 22 }}
        >
          {reservation.status === "PENDING" && (
            <>
              <Button onClick={pay} disabled={busy || !reservation.secondsRemaining}>
                {busy ? "Folyamatban…" : "Fizetés · demó"}
              </Button>
              <Button kind="danger" onClick={cancel} disabled={busy}>
                Foglalás lemondása
              </Button>
            </>
          )}
          {reservation.status === "CONFIRMED" && (
            <Button onClick={downloadTicket}>E-jegy letöltése ↓</Button>
          )}
          <Button as={Link} href={`/events/${reservation.eventId}`} kind="tertiary">
            Esemény megtekintése
          </Button>
        </Stack>
        {message && (
          <InlineNotification
            className={styles.message}
            kind="success"
            lowContrast
            hideCloseButton
            title="Fizetés sikeres"
            subtitle={message}
          />
        )}
        {error && (
          <InlineNotification
            className={styles.message}
            kind="error"
            lowContrast
            hideCloseButton
            title="A művelet nem sikerült"
            subtitle={error}
          />
        )}
        <p className={styles.notice}>
          A demó fizetés tesztelési célú, valódi pénzmozgás nem történik.
        </p>
      </Section>
    </div>
  );
}
