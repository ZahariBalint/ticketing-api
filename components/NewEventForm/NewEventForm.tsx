"use client";
import styles from "./NewEventForm.module.scss";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { responseError, useApi } from "@/app/providers";
import { Button, InlineNotification, Select, SelectItem, Stack, TextInput } from "@carbon/react";
import {
  TicketTypesEditor,
  type TicketTypeDraft,
} from "@/components/TicketTypesEditor/TicketTypesEditor";

export function NewEventForm() {
  const { request, ready } = useApi();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ticketTypes, setTicketTypes] = useState<TicketTypeDraft[]>([
    { key: "ticket-initial", name: "Belépő", price: "", totalQuantity: "" },
  ]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await request("/api/v1/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.get("title"),
          location: form.get("location"),
          startTime: new Date(String(form.get("startTime"))).toISOString(),
          endTime: new Date(String(form.get("endTime"))).toISOString(),
          status: form.get("status"),
          description: form.get("description"),
          ticketTypes: ticketTypes.map(({ name, price, totalQuantity }) => ({
            name,
            price: Number(price),
            totalQuantity: Number(totalQuantity),
          })),
        }),
      });
      if (!response.ok) throw new Error(await responseError(response));
      const created = await response.json();
      router.push(`/events/${created.id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Az esemény létrehozása nem sikerült.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={styles.panel} onSubmit={submit}>
      <Stack gap={6}>
        <div className={styles.formGrid}>
          <TextInput
            id="title"
            name="title"
            labelText="Esemény címe"
            required
            minLength={2}
            maxLength={200}
          />
          <TextInput
            id="location"
            name="location"
            labelText="Helyszín"
            required
            minLength={2}
            maxLength={255}
          />
          <TextInput
            id="startTime"
            name="startTime"
            labelText="Kezdés"
            type="datetime-local"
            required
          />
          <TextInput
            id="endTime"
            name="endTime"
            labelText="Befejezés"
            type="datetime-local"
            required
          />
          <Select id="status" name="status" labelText="Állapot" defaultValue="DRAFT">
            <SelectItem value="DRAFT" text="Piszkozat" />
            <SelectItem value="PUBLISHED" text="Közzétéve" />
          </Select>
          <TextInput id="description" name="description" labelText="Leírás" maxLength={10000} />
        </div>
        <TicketTypesEditor ticketTypes={ticketTypes} onChange={setTicketTypes} />
        {error && (
          <InlineNotification
            kind="error"
            lowContrast
            hideCloseButton
            title="Nem sikerült létrehozni az eseményt"
            subtitle={error}
          />
        )}
        <Button type="submit" disabled={busy || !ready}>
          {busy ? "Mentés…" : "Esemény létrehozása"}
        </Button>
      </Stack>
    </form>
  );
}
