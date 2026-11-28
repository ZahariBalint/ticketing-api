"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { responseError, useApi } from "@/app/providers";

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
  const { request } = useApi();
  const [applications, setApplications] = useState<Application[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    request("/api/v1/performers/me/applications")
      .then(async (response) => {
        if (!response.ok) throw new Error(await responseError(response));
        const body = await response.json();
        if (active) setApplications(body.applications);
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "A jelentkezések nem tölthetők be."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [request]);

  if (loading) return <div className="loading">Jelentkezések betöltése…</div>;
  if (error) return <div className="message error">{error}</div>;
  if (!applications.length) return <div className="empty"><strong>Még nincs jelentkezésed.</strong>Válassz egy eseményt az előadói portálon.</div>;
  return (
    <section className="panel">
      {applications.map((application) => (
        <div className="application-row" key={application.id}>
          <div>
            <Link href={`/events/${application.eventId}`}><strong>{application.eventTitle}</strong></Link>
            <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{application.stageName} · {application.genre} · {application.location}</div>
            <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>Beküldve: {new Date(application.appliedAt).toLocaleDateString("hu-HU")}</div>
          </div>
          <span className={`status ${application.status}`}>{application.status}</span>
        </div>
      ))}
    </section>
  );
}
