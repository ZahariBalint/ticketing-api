"use client";

import styles from "./TicketTypesEditor.module.scss";
import { Button, Heading, Section, Stack, TextInput } from "@carbon/react";

export type TicketTypeDraft = {
  key: string;
  id?: number;
  name: string;
  price: string;
  totalQuantity: string;
};

type TicketTypesEditorProps = {
  ticketTypes: TicketTypeDraft[];
  onChange: (ticketTypes: TicketTypeDraft[]) => void;
};

export function TicketTypesEditor({ ticketTypes, onChange }: TicketTypesEditorProps) {
  function updateTicket(index: number, field: "name" | "price" | "totalQuantity", value: string) {
    onChange(
      ticketTypes.map((ticket, ticketIndex) =>
        ticketIndex === index ? { ...ticket, [field]: value } : ticket,
      ),
    );
  }

  function addTicket() {
    if (ticketTypes.length >= 20) return;
    onChange([
      ...ticketTypes,
      { key: crypto.randomUUID(), name: "", price: "", totalQuantity: "" },
    ]);
  }

  function removeTicket(index: number) {
    if (ticketTypes.length <= 1) return;
    onChange(ticketTypes.filter((_, ticketIndex) => ticketIndex !== index));
  }

  return (
    <Section>
      <Stack gap={5}>
        <Stack className={styles.heading} orientation="horizontal" gap={5}>
          <div>
            <Heading>Jegytípusok</Heading>
            <p>Legfeljebb 20 típus adható meg, például bérlet, napi vagy kedvezményes jegy.</p>
          </div>
          <Button
            type="button"
            kind="tertiary"
            onClick={addTicket}
            disabled={ticketTypes.length >= 20}
          >
            + Jegytípus
          </Button>
        </Stack>
        <Stack gap={5}>
          {ticketTypes.map((ticket, index) => (
            <div className={styles.ticket} key={ticket.key}>
              <TextInput
                id={`ticket-name-${ticket.key}`}
                labelText="Jegytípus neve"
                placeholder="Például: Bérlet"
                value={ticket.name}
                onChange={(event) => updateTicket(index, "name", event.currentTarget.value)}
                required
                minLength={1}
                maxLength={50}
              />
              <TextInput
                id={`ticket-price-${ticket.key}`}
                labelText="Ár (Ft)"
                type="number"
                min="0"
                step="100"
                value={ticket.price}
                onChange={(event) => updateTicket(index, "price", event.currentTarget.value)}
                required
              />
              <TextInput
                id={`ticket-quantity-${ticket.key}`}
                labelText="Jegyek száma"
                type="number"
                min="1"
                step="1"
                value={ticket.totalQuantity}
                onChange={(event) =>
                  updateTicket(index, "totalQuantity", event.currentTarget.value)
                }
                required
              />
              <Button
                type="button"
                kind="danger--tertiary"
                onClick={() => removeTicket(index)}
                disabled={ticketTypes.length <= 1}
                aria-label={`${ticket.name || "Jegytípus"} törlése`}
              >
                Törlés
              </Button>
            </div>
          ))}
        </Stack>
      </Stack>
    </Section>
  );
}
