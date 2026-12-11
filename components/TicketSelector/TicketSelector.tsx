"use client";
import styles from "./TicketSelector.module.scss";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { responseError, useApi } from "@/app/providers";
import { Button, InlineNotification, Select, SelectItem, Stack } from "@carbon/react";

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

  if (!ready)
    return <div className={styles.notice}>A foglaláshoz jelentkezz be vásárlói fiókoddal.</div>;
  return (
    <div>
      {ticketTypes.map((ticket) => (
        <Stack className={styles.ticketRow} key={ticket.id} orientation="horizontal" gap={5}>
          <div>
            <strong>{ticket.name}</strong>
            <div className={styles.muted} style={{ fontSize: 12, marginTop: 5 }}>
              {Number(ticket.price).toLocaleString("hu-HU")} Ft · {ticket.availableQuantity}{" "}
              elérhető
            </div>
          </div>
          <Stack className={styles.inlineActions} orientation="horizontal" gap={3}>
            <Select
              id={`quantity-${ticket.id}`}
              labelText="Darabszám"
              hideLabel
              name={`quantity-${ticket.id}`}
              value={quantities[ticket.id] || 1}
              onChange={(event) =>
                setQuantities((current) => ({
                  ...current,
                  [ticket.id]: Number(event.target.value),
                }))
              }
            >
              {Array.from({ length: Math.min(10, ticket.availableQuantity) }, (_, index) => (
                <SelectItem value={index + 1} text={`${index + 1} db`} key={index} />
              ))}
            </Select>
            <Button
              size="sm"
              onClick={() => reserve(ticket.id)}
              disabled={!ticket.availableQuantity || busy === ticket.id}
            >
              {busy === ticket.id ? "…" : "Foglalás"}
            </Button>
          </Stack>
        </Stack>
      ))}
      {error && (
        <InlineNotification
          className={styles.message}
          kind="error"
          lowContrast
          hideCloseButton
          title="A foglalás nem sikerült"
          subtitle={error}
        />
      )}
    </div>
  );
}
