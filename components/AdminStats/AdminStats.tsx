"use client";
import "./AdminStats.module.scss";

import { useEffect, useState } from "react";
import { responseError, useApi } from "@/app/providers";
import { InlineLoading } from "@carbon/react";
import { ApiNotification } from "@/components/ApiNotification/ApiNotification";

interface Stats {
  postgres: { database: string; users: string; events: string; reservations: string };
  mongodb: { eventDetails: number; reviews: number };
  redis: { keyspaceHits: number; keyspaceMisses: number; totalCommandsProcessed: number };
}

export function AdminStats() {
  const { request } = useApi();
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [raw, setRaw] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    request("/api/v1/admin/storage-stats", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(await responseError(response));
        const body = await response.json();
        if (active) { setStats(body); setRaw(body); }
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "A statisztikák nem tölthetők be."); });
    return () => { active = false; };
  }, [request]);

  if (error) return <ApiNotification kind="error" title="Nem sikerült betölteni a statisztikákat" message={error} />;
  if (!stats) return <div className="loading"><InlineLoading description="Tárolási adatok betöltése" status="active" /></div>;
  const redisTotal = stats.redis.keyspaceHits + stats.redis.keyspaceMisses;
  const hitRatio = redisTotal ? `${((stats.redis.keyspaceHits / redisTotal) * 100).toFixed(1)}%` : "—";
  return (
    <>
      <div className="stat-grid">
        <div className="stat-card"><span>PostgreSQL · események</span><strong>{Number(stats.postgres.events).toLocaleString("hu-HU")}</strong><small className="muted">DB: {stats.postgres.database}</small></div>
        <div className="stat-card"><span>Felhasználók / foglalások</span><strong>{Number(stats.postgres.users).toLocaleString("hu-HU")} / {Number(stats.postgres.reservations).toLocaleString("hu-HU")}</strong><small className="muted">PostgreSQL</small></div>
        <div className="stat-card"><span>Redis cache hit-ratio</span><strong>{hitRatio}</strong><small className="muted">{stats.redis.totalCommandsProcessed.toLocaleString("hu-HU")} parancs</small></div>
        <div className="stat-card"><span>MongoDB · eseményrészletek</span><strong>{stats.mongodb.eventDetails}</strong><small className="muted">Technikai riderek</small></div>
        <div className="stat-card"><span>MongoDB · értékelések</span><strong>{stats.mongodb.reviews}</strong><small className="muted">Vásárlói visszajelzések</small></div>
      </div>
      <div style={{ marginTop: 18 }} className="panel"><h2>Tárolási válasz</h2><pre className="json-view">{JSON.stringify(raw, null, 2)}</pre></div>
    </>
  );
}
