"use client";
import "./ReservationDetail.module.scss";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useApi, responseError } from "@/app/providers";
import { ReservationTimer } from "@/components/ReservationTimer/ReservationTimer";
import { Button, InlineNotification, InlineLoading } from "@carbon/react";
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
  const { request } = useApi();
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
    let active = true;
    load().catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "A foglalás nem tölthető be."); });
    return () => { active = false; };
  }, [load]);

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
        setError(`${reason instanceof Error ? reason.message : "A fizetés nem sikerült."} A foglalás állapotát sem sikerült frissíteni: ${refreshError instanceof Error ? refreshError.message : "ismeretlen hiba"}`);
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

  if (error && !reservation) return <div className="shell page"><ApiNotification kind="error" title="A foglalás nem érhető el" message={error} /></div>;
  if (!reservation) return <div className="shell page loading"><InlineLoading description="Foglalás betöltése" status="active" /></div>;

  return (
    <div className="shell page">
      <div className="page-title">
        <span className="eyebrow">Foglalás #{reservation.id}</span>
        <h1>{reservation.status === "CONFIRMED" ? "Ott találkozunk." : "A helyed félretettük."}</h1>
        <p>{reservation.eventTitle} · {reservation.ticketName}</p>
      </div>
      <div className="detail-layout">
        <section className="panel">
          <div className="reservation-line"><span className="muted">Állapot</span><StatusTag status={reservation.status} /></div>
          <div className="reservation-line"><span className="muted">Jegy</span><strong>{reservation.ticketName} · {reservation.quantity} db</strong></div>
          <div className="reservation-line"><span className="muted">Fizetendő</span><strong>{Number(reservation.totalPrice).toLocaleString("hu-HU")} Ft</strong></div>
          {reservation.status === "PENDING" && <div className="reservation-line"><span className="muted">Lejárat</span><ReservationTimer seconds={reservation.secondsRemaining} /></div>}
          <div className="inline-actions" style={{ marginTop: 22 }}>
            {reservation.status === "PENDING" && <>
              <Button onClick={pay} disabled={busy || !reservation.secondsRemaining}>{busy ? "Folyamatban…" : "Fizetés · demó"}</Button>
              <Button kind="danger" onClick={cancel} disabled={busy}>Foglalás lemondása</Button>
            </>}
            {reservation.status === "CONFIRMED" && <Button onClick={downloadTicket}>E-jegy letöltése ↓</Button>}
            <Button as={Link} href={`/events/${reservation.eventId}`} kind="tertiary">Esemény megtekintése</Button>
          </div>
          {message && <InlineNotification className="message" kind="success" lowContrast hideCloseButton title="Fizetés sikeres" subtitle={message} />}
          {error && <InlineNotification className="message" kind="error" lowContrast hideCloseButton title="A művelet nem sikerült" subtitle={error} />}
          <p className="notice">A demó fizetés tesztelési célú, valódi pénzmozgás nem történik.</p>
        </section>
      </div>
    </div>
  );
}
