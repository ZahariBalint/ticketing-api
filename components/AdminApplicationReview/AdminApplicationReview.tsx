"use client";
import styles from "./AdminApplicationReview.module.scss";

import { useCallback, useEffect, useState } from "react";
import { responseError, useApi } from "@/app/providers";
import { Button, Heading, InlineLoading, Section, Stack } from "@carbon/react";
import { ApiNotification } from "@/components/ApiNotification/ApiNotification";
import { StatusTag } from "@/components/StatusTag/StatusTag";

interface Application {
  id: number;
  eventId: number;
  eventTitle: string;
  performerEmail: string;
  stageName: string;
  genre: string;
  requestedFee: number | string;
  status: string;
  technicalRider: Record<string, string>;
}

export function AdminApplicationReview() {
  const { request, ready } = useApi();
  const [applications, setApplications] = useState<Application[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => {
    const response = await request("/api/v1/admin/applications", { cache: "no-store" });
    if (!response.ok) throw new Error(await responseError(response));
    const body = await response.json();
    setApplications(body.applications);
  }, [request]);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    load()
      .catch((reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason.message : "A jelentkezések nem tölthetők be.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [load, ready]);

  async function decide(id: number, status: "APPROVED" | "REJECTED") {
    setBusy(id);
    setError("");
    try {
      const response = await request(`/api/v1/admin/applications/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/merge-patch+json" },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) throw new Error(await responseError(response));
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "A jelentkezés frissítése nem sikerült.");
    } finally {
      setBusy(null);
    }
  }

  if (loading)
    return (
      <div className={styles.loading}>
        <InlineLoading description="Jelentkezések betöltése" status="active" />
      </div>
    );
  if (error && !applications.length)
    return (
      <ApiNotification
        kind="error"
        title="Nem sikerült betölteni a jelentkezéseket"
        message={error}
      />
    );
  if (!applications.length)
    return (
      <div className={styles.empty}>
        <strong>Nincs elbírálandó jelentkezés.</strong>Az új kérelmek itt jelennek meg.
      </div>
    );

  return (
    <Stack gap="14px">
      {error && <ApiNotification kind="error" title="A módosítás nem sikerült" message={error} />}
      {applications.map((application) => (
        <Section as="article" className={styles.panel} key={application.id} level={2}>
          <Stack className={styles.sectionHead} orientation="horizontal" gap={5}>
            <div>
              <span className={styles.eyebrow}>{application.eventTitle}</span>
              <Heading style={{ marginTop: 8, marginBottom: 5 }}>{application.stageName}</Heading>
              <p>
                {application.genre} · {application.performerEmail}
              </p>
            </div>
            <StatusTag status={application.status} />
          </Stack>
          <Stack className={styles.reservationLine} orientation="horizontal" gap={5}>
            <span className={styles.muted}>Igényelt tiszteletdíj</span>
            <strong>{Number(application.requestedFee).toLocaleString("hu-HU")} Ft</strong>
          </Stack>
          <Stack className={styles.reservationLine} orientation="horizontal" gap={5}>
            <span className={styles.muted}>Technikai rider</span>
            <div>
              {Object.entries(application.technicalRider || {})
                .filter(([, value]) => value)
                .map(([key, value]) => (
                  <div key={key} style={{ textAlign: "right" }}>
                    <span className={styles.muted}>{key}: </span>
                    {value}
                  </div>
                ))}
            </div>
          </Stack>
          {application.status === "PENDING" && (
            <Stack
              className={styles.inlineActions}
              orientation="horizontal"
              gap={3}
              style={{ marginTop: 17 }}
            >
              <Button
                size="sm"
                onClick={() => decide(application.id, "APPROVED")}
                disabled={busy === application.id}
              >
                Jóváhagyás
              </Button>
              <Button
                kind="danger"
                size="sm"
                onClick={() => decide(application.id, "REJECTED")}
                disabled={busy === application.id}
              >
                Elutasítás
              </Button>
            </Stack>
          )}
        </Section>
      ))}
    </Stack>
  );
}
