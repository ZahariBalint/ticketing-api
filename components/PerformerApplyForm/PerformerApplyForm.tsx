"use client";
import styles from "./PerformerApplyForm.module.scss";
import { useState, type FormEvent } from "react";
import { responseError, useApi } from "@/app/providers";
import {
  Button,
  Heading,
  InlineNotification,
  Section,
  Stack,
  TextArea,
  TextInput,
} from "@carbon/react";

export function PerformerApplyForm({ eventId }: { eventId: string }) {
  const { request, ready } = useApi();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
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
    <Section className={styles.panel}>
      <span className={styles.eyebrow}>Előadói jelentkezés</span>
      <Heading style={{ marginTop: 9 }}>Hozd el a zenéd.</Heading>
      <form onSubmit={submit}>
        <Stack gap={6}>
          <TextInput
            id="stageName"
            name="stageName"
            labelText="Művésznév / zenekar"
            required
            minLength={2}
            maxLength={100}
          />
          <TextInput
            id="genre"
            name="genre"
            labelText="Műfaj"
            required
            minLength={2}
            maxLength={50}
          />
          <TextInput
            id="requestedFee"
            name="requestedFee"
            labelText="Tiszteletdíj (Ft)"
            type="number"
            min="0"
            step="1000"
            required
          />
          <TextInput id="soundSystem" name="soundSystem" labelText="Hangtechnika" />
          <TextInput id="lighting" name="lighting" labelText="Fénytechnika" />
          <TextInput id="stageDimensions" name="stageDimensions" labelText="Színpad mérete" />
          <TextArea
            id="specialRequests"
            name="specialRequests"
            labelText="Egyéb igény"
            maxLength={2000}
          />
          {error && (
            <InlineNotification
              kind="error"
              lowContrast
              hideCloseButton
              title="A jelentkezés nem sikerült"
              subtitle={error}
            />
          )}
          {message && (
            <InlineNotification
              kind="success"
              lowContrast
              hideCloseButton
              title="Jelentkezés elküldve"
              subtitle={message}
            />
          )}
          <Button type="submit" disabled={busy || !ready}>
            {busy ? "Küldés…" : "Jelentkezés elküldése"}
          </Button>
        </Stack>
      </form>
    </Section>
  );
}
