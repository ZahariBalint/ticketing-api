"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { responseError, useApi } from "@/app/providers";

export function NewEventForm() {
  const { request } = useApi();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
          ticketTypes: [{
            name: form.get("ticketName"),
            price: Number(form.get("price")),
            totalQuantity: Number(form.get("quantity")),
          }],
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
    <form className="panel form" onSubmit={submit}>
      <div className="form-grid">
        <div className="field"><label htmlFor="title">Esemény címe</label><input id="title" name="title" required minLength={2} maxLength={200} /></div>
        <div className="field"><label htmlFor="location">Helyszín</label><input id="location" name="location" required minLength={2} maxLength={255} /></div>
        <div className="field"><label htmlFor="startTime">Kezdés</label><input id="startTime" name="startTime" type="datetime-local" required /></div>
        <div className="field"><label htmlFor="endTime">Befejezés</label><input id="endTime" name="endTime" type="datetime-local" required /></div>
        <div className="field"><label htmlFor="status">Állapot</label><select id="status" name="status"><option value="DRAFT">Piszkozat</option><option value="PUBLISHED">Közzétéve</option></select></div>
        <div className="field"><label htmlFor="description">Leírás</label><input id="description" name="description" maxLength={10000} /></div>
        <div className="field"><label htmlFor="ticketName">Jegytípus neve</label><input id="ticketName" name="ticketName" required defaultValue="Belépő" maxLength={50} /></div>
        <div className="field"><label htmlFor="price">Ár (Ft)</label><input id="price" name="price" type="number" min="0" step="100" required /></div>
        <div className="field"><label htmlFor="quantity">Jegyek száma</label><input id="quantity" name="quantity" type="number" min="1" required /></div>
      </div>
      {error && <div className="message error">{error}</div>}
      <button className="button" disabled={busy}>{busy ? "Mentés…" : "Esemény létrehozása"}</button>
    </form>
  );
}
