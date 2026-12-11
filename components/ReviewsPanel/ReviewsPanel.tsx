"use client";
import styles from "./ReviewsPanel.module.scss";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { responseError, useApi } from "@/app/providers";
import {
  Button,
  Heading,
  InlineNotification,
  Section,
  Select,
  SelectItem,
  Stack,
  Tag,
  TextArea,
} from "@carbon/react";

interface Review {
  id: string;
  userName?: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export function ReviewsPanel({ eventId, canReview }: { eventId: string; canReview: boolean }) {
  const { request, ready } = useApi();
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
    load().catch((reason: unknown) => {
      if (active)
        setError(reason instanceof Error ? reason.message : "Az értékelések nem tölthetők be.");
    });
    return () => {
      active = false;
    };
  }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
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
    <Section className={styles.panel}>
      <span className={styles.eyebrow}>Közösségi visszajelzések</span>
      <Heading style={{ marginTop: 9 }}>Értékelések</Heading>
      {!reviews.length && <p className={styles.muted}>Még nincs értékelés ehhez az eseményhez.</p>}
      {reviews.map((review) => (
        <Stack className={styles.applicationRow} key={review.id} orientation="horizontal" gap={5}>
          <div>
            <strong>{review.userName || "Résztvevő"}</strong>
            <div className={styles.muted} style={{ fontSize: 12, marginTop: 5 }}>
              {review.comment}
            </div>
          </div>
          <Tag type="blue" size="sm">
            {review.rating}/5
          </Tag>
        </Stack>
      ))}
      {canReview && (
        <form onSubmit={submit} style={{ marginTop: 17 }}>
          <Stack gap={6}>
            <div className={styles.formGrid}>
              <Select id="rating" name="rating" labelText="Értékelés" defaultValue="5">
                <SelectItem value="5" text="5 — Kiváló" />
                <SelectItem value="4" text="4 — Nagyon jó" />
                <SelectItem value="3" text="3 — Jó" />
                <SelectItem value="2" text="2 — Közepes" />
                <SelectItem value="1" text="1 — Gyenge" />
              </Select>
              <TextArea
                id="comment"
                name="comment"
                labelText="Vélemény"
                required
                minLength={2}
                maxLength={2000}
              />
            </div>
            {error && (
              <InlineNotification
                kind="error"
                lowContrast
                hideCloseButton
                title="Nem sikerült az értékelés"
                subtitle={error}
              />
            )}
            {message && (
              <InlineNotification
                kind="success"
                lowContrast
                hideCloseButton
                title="Értékelés elküldve"
                subtitle={message}
              />
            )}
            <Button type="submit" disabled={!ready}>
              Értékelés elküldése
            </Button>
          </Stack>
        </form>
      )}
    </Section>
  );
}
