"use client";

import { useState, type FormEvent } from "react";
import { responseError, useApi } from "@/app/providers";

export function PerformerApplyForm({ eventId }: { eventId: string }) {
  const { request } = useApi();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const rider = {
      soundSystem: form.get("soundSystem"),
      lighting: form.get("lighting"),
      stageDimensions: form.get("stageDimensions"),
      specialRequests: form.get("specialRequests"),
    };
    try {
      const response = await request(`/api/v1/events/${eventId}/applications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stageName: form.get("stageName"),
          genre: form.get("genre"),
          requestedFee: Number(form.get("requestedFee")),
          technicalRider: rider,
        }),
      });
      if (!response.ok) throw new Error(await responseError(response));
      setMessage("A jelentkezést elküldtük az adminisztrátornak.");
      formElement.reset();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "A jelentkezés nem sikerült.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <span className="eyebrow">Előadói jelentkezés</span>
      <h2 style={{ marginTop: 9 }}>Hozd el a zenéd.</h2>
      <form className="form" onSubmit={submit}>
        <div className="field"><label htmlFor="stageName">Művésznév / zenekar</label><input id="stageName" name="stageName" required minLength={2} maxLength={100} /></div>
        <div className="field"><label htmlFor="genre">Műfaj</label><input id="genre" name="genre" required minLength={2} maxLength={50} /></div>
        <div className="field"><label htmlFor="requestedFee">Tiszteletdíj (Ft)</label><input id="requestedFee" name="requestedFee" type="number" min="0" step="1000" required /></div>
        <div className="field"><label htmlFor="soundSystem">Hangtechnika</label><input id="soundSystem" name="soundSystem" /></div>
        <div className="field"><label htmlFor="lighting">Fénytechnika</label><input id="lighting" name="lighting" /></div>
        <div className="field"><label htmlFor="stageDimensions">Színpad mérete</label><input id="stageDimensions" name="stageDimensions" /></div>
        <div className="field"><label htmlFor="specialRequests">Egyéb igény</label><textarea id="specialRequests" name="specialRequests" maxLength={2000} /></div>
        {error && <div className="message error">{error}</div>}
        {message && <div className="message success">{message}</div>}
        <button className="button" disabled={busy}>{busy ? "Küldés…" : "Jelentkezés elküldése"}</button>
      </form>
    </section>
  );
}
