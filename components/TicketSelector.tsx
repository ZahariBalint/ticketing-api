"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { responseError, useApi } from "@/app/providers";

interface TicketType {
  id: number;
  name: string;
  price: number | string;
  availableQuantity: number;
}

export function TicketSelector({ ticketTypes }: { ticketTypes: TicketType[] }) {
  const { request, ready } = useApi();
  const router = useRouter();
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  async function reserve(ticketTypeId: number) {
    setError("");
    setBusy(ticketTypeId);
    try {
      const response = await request("/api/v1/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketTypeId, quantity: quantities[ticketTypeId] || 1 }),
      });
      if (!response.ok) throw new Error(await responseError(response));
      const reservation = await response.json();
      router.push(`/reservations/${reservation.id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "A foglalás nem sikerült.");
    } finally {
      setBusy(null);
    }
  }

  if (!ready) return <div className="notice">A foglaláshoz jelentkezz be vásárlói fiókoddal.</div>;
  return (
    <div>
      {ticketTypes.map((ticket) => (
        <div className="ticket-row" key={ticket.id}>
          <div><strong>{ticket.name}</strong><div className="muted" style={{ fontSize: 12, marginTop: 5 }}>{Number(ticket.price).toLocaleString("hu-HU")} Ft · {ticket.availableQuantity} elérhető</div></div>
          <div className="inline-actions">
            <select aria-label={`${ticket.name} darabszám`} value={quantities[ticket.id] || 1} onChange={(event) => setQuantities((current) => ({ ...current, [ticket.id]: Number(event.target.value) }))}>
              {Array.from({ length: Math.min(10, ticket.availableQuantity) }, (_, index) => <option value={index + 1} key={index}>{index + 1} db</option>)}
            </select>
            <button className="button small" onClick={() => reserve(ticket.id)} disabled={!ticket.availableQuantity || busy === ticket.id}>
              {busy === ticket.id ? "…" : "Foglalás"}
            </button>
          </div>
        </div>
      ))}
      {error && <div className="message error" role="alert">{error}</div>}
    </div>
  );
}
