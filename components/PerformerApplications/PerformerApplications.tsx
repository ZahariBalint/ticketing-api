"use client";
import styles from "./PerformerApplications.module.scss";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { responseError, useApi } from "@/app/providers";
import { InlineLoading, Section, Stack } from "@carbon/react";
import { ApiNotification } from "@/components/ApiNotification/ApiNotification";
import { StatusTag } from "@/components/StatusTag/StatusTag";
import { PerformerApplicationEditor } from "@/components/PerformerApplicationEditor/PerformerApplicationEditor";

type TechnicalRider = {
  soundSystem?: string;
  lighting?: string;
  stageDimensions?: string;
  specialRequests?: string;
};

interface Application {
  id: number;
  eventId: number;
  eventTitle: string;
  location: string;
  stageName: string;
  genre: string;
  requestedFee: number | string;
  status: string;
  appliedAt: string;
  technicalRider: TechnicalRider;
}

export function PerformerApplications() {
  const { request, ready } = useApi();
  const [applications, setApplications] = useState<Application[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const fetchApplications = useCallback(async () => {
    const response = await request("/api/v1/performers/me/applications", { cache: "no-store" });
    if (!response.ok) throw new Error(await responseError(response));
    const body = await response.json();
    return body.applications;
  }, [request]);

  const loadApplications = useCallback(async () => {
    setApplications(await fetchApplications());
  }, [fetchApplications]);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    fetchApplications()
      .then((items) => {
        if (active) setApplications(items);
      })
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
  }, [fetchApplications, ready]);

  if (loading)
    return (
      <div className={styles.loading}>
        <InlineLoading description="Jelentkezések betöltése" status="active" />
      </div>
    );
  if (error)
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
        <strong>Még nincs jelentkezésed.</strong>Válassz egy eseményt az előadói portálon.
      </div>
    );
  return (
    <Section className={styles.panel}>
      {applications.map((application) => (
        <Stack
          className={styles.applicationRow}
          key={application.id}
          orientation="horizontal"
          gap={5}
        >
          <div>
            <Link href={`/events/${application.eventId}`}>
              <strong>{application.eventTitle}</strong>
            </Link>
            <div className={styles.muted} style={{ fontSize: 12, marginTop: 6 }}>
              {application.stageName} · {application.genre} · {application.location}
            </div>
            <div className={styles.muted} style={{ fontSize: 11, marginTop: 4 }}>
              Beküldve: {new Date(application.appliedAt).toLocaleDateString("hu-HU")}
            </div>
          </div>
          <Stack className={styles.actions} orientation="horizontal" gap={3}>
            <StatusTag status={application.status} />
            {application.status === "PENDING" && (
              <PerformerApplicationEditor application={application} onChanged={loadApplications} />
            )}
          </Stack>
        </Stack>
      ))}
    </Section>
  );
}
