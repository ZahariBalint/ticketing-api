"use client";
import styles from "./PerformerApplications.module.scss";
import { useEffect, useState } from "react";
import Link from "next/link";
import { responseError, useApi } from "@/app/providers";
import { InlineLoading } from "@carbon/react";
import { ApiNotification } from "@/components/ApiNotification/ApiNotification";
import { StatusTag } from "@/components/StatusTag/StatusTag";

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
}

export function PerformerApplications() {
  const { request, ready } = useApi();
  const [applications, setApplications] = useState<Application[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    request("/api/v1/performers/me/applications")
      .then(async (response) => {
        if (!response.ok) throw new Error(await responseError(response));
        const body = await response.json();
        if (active) setApplications(body.applications);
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
  }, [ready, request]);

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
    <section className={styles.panel}>
      {applications.map((application) => (
        <div className={styles.applicationRow} key={application.id}>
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
          <StatusTag status={application.status} />
        </div>
      ))}
    </section>
  );
}
