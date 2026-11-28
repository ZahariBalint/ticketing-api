"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { responseError, useApi } from "@/app/providers";

interface Review {
  id: string;
  userName?: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export function ReviewsPanel({ eventId, canReview }: { eventId: string; canReview: boolean }) {
  const { request } = useApi();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const response = await request(`/api/v1/events/${eventId}/reviews`);
    if (!response.ok) throw new Error(await responseError(response));
    const body = await response.json();
    setReviews(body.reviews);
  }, [eventId, request]);

  useEffect(() => {
    let active = true;
    load().catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Az értékelések nem tölthetők be."); });
    return () => { active = false; };
  }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError("");
    setMessage("");
    const form = new FormData(formElement);
    try {
      const response = await request(`/api/v1/events/${eventId}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating: Number(form.get("rating")), comment: form.get("comment") }),
      });
      if (!response.ok) throw new Error(await responseError(response));
      setMessage("Köszönjük az értékelést!");
      formElement.reset();
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Az értékelés nem sikerült.");
    }
  }

  return (
    <section className="panel">
      <span className="eyebrow">Közösségi visszajelzések</span>
      <h2 style={{ marginTop: 9 }}>Értékelések</h2>
      {!reviews.length && <p className="muted">Még nincs értékelés ehhez az eseményhez.</p>}
      {reviews.map((review) => (
        <div className="application-row" key={review.id}>
          <div><strong>{review.userName || "Résztvevő"}</strong><div className="muted" style={{ fontSize: 12, marginTop: 5 }}>{review.comment}</div></div>
          <span className="status">{review.rating}/5</span>
        </div>
      ))}
      {canReview && <form className="form" onSubmit={submit} style={{ marginTop: 17 }}>
        <div className="form-grid">
          <div className="field"><label htmlFor="rating">Értékelés</label><select id="rating" name="rating" defaultValue="5"><option value="5">5 — Kiváló</option><option value="4">4 — Nagyon jó</option><option value="3">3 — Jó</option><option value="2">2 — Közepes</option><option value="1">1 — Gyenge</option></select></div>
          <div className="field"><label htmlFor="comment">Vélemény</label><textarea id="comment" name="comment" required minLength={2} maxLength={2000} /></div>
        </div>
        {error && <div className="message error">{error}</div>}
        {message && <div className="message success">{message}</div>}
        <button className="button">Értékelés elküldése</button>
      </form>}
    </section>
  );
}
