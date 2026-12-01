"use client";
import styles from "./NewEventForm.module.scss";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { responseError, useApi } from "@/app/providers";
import { Button, InlineNotification, Select, SelectItem, TextInput } from "@carbon/react";

export function NewEventForm() {
  const { request, ready } = useApi();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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
          ticketTypes: [
            {
              name: form.get("ticketName"),
              price: Number(form.get("price")),
              totalQuantity: Number(form.get("quantity")),
            },
          ],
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
    <form className={`${styles.panel} ${styles.form}`} onSubmit={submit}>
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
        <TextInput
          id="ticketName"
          name="ticketName"
          labelText="Jegytípus neve"
          required
          defaultValue="Belépő"
          maxLength={50}
        />
        <TextInput
          id="price"
          name="price"
          labelText="Ár (Ft)"
          type="number"
          min="0"
          step="100"
          required
        />
        <TextInput
          id="quantity"
          name="quantity"
          labelText="Jegyek száma"
          type="number"
          min="1"
          required
        />
      </div>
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
    </form>
  );
}
