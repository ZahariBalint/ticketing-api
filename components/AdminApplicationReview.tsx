"use client";

import { useCallback, useEffect, useState } from "react";
import { responseError, useApi } from "@/app/providers";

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
  const { request } = useApi();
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
    let active = true;
    load().catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "A jelentkezések nem tölthetők be."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [load]);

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

  if (loading) return <div className="loading">Jelentkezések betöltése…</div>;
  if (error && !applications.length) return <div className="message error">{error}</div>;
  if (!applications.length) return <div className="empty"><strong>Nincs elbírálandó jelentkezés.</strong>Az új kérelmek itt jelennek meg.</div>;

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {error && <div className="message error">{error}</div>}
      {applications.map((application) => (
        <article className="panel" key={application.id}>
          <div className="section-head">
            <div><span className="eyebrow">{application.eventTitle}</span><h2 style={{ marginTop: 8, marginBottom: 5 }}>{application.stageName}</h2><p>{application.genre} · {application.performerEmail}</p></div>
            <span className={`status ${application.status}`}>{application.status}</span>
          </div>
          <div className="reservation-line"><span className="muted">Igényelt tiszteletdíj</span><strong>{Number(application.requestedFee).toLocaleString("hu-HU")} Ft</strong></div>
          <div className="reservation-line"><span className="muted">Technikai rider</span><div>{Object.entries(application.technicalRider || {}).filter(([, value]) => value).map(([key, value]) => <div key={key} style={{ textAlign: "right" }}><span className="muted">{key}: </span>{value}</div>)}</div></div>
          {application.status === "PENDING" && <div className="inline-actions" style={{ marginTop: 17 }}>
            <button className="button small" onClick={() => decide(application.id, "APPROVED")} disabled={busy === application.id}>Jóváhagyás</button>
            <button className="button danger small" onClick={() => decide(application.id, "REJECTED")} disabled={busy === application.id}>Elutasítás</button>
          </div>}
        </article>
      ))}
    </div>
  );
}
