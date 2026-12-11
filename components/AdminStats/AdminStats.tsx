"use client";
import styles from "./AdminStats.module.scss";

import { useEffect, useState } from "react";
import { responseError, useApi } from "@/app/providers";
import { Heading, InlineLoading, Section } from "@carbon/react";
import { ApiNotification } from "@/components/ApiNotification/ApiNotification";

interface Stats {
  postgres: { database: string; users: string; events: string; reservations: string };
  mongodb: { eventDetails: number; reviews: number };
  redis: {
    keyspaceHits: number;
    keyspaceMisses: number;
    totalCommandsProcessed: number;
    publicEventCache: {
      hits: number;
      misses: number;
      writes: number;
      invalidations: number;
      errors: number;
    };
  };
}

export function AdminStats() {
  const { request, ready } = useApi();
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [raw, setRaw] = useState<unknown>(null);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    request("/api/v1/admin/storage-stats", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(await responseError(response));
        const body = await response.json();
        if (active) {
          setStats(body);
          setRaw(body);
        }
      })
      .catch((reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason.message : "A statisztikák nem tölthetők be.");
      });
    return () => {
      active = false;
    };
  }, [ready, request]);

  if (error)
    return (
      <ApiNotification
        kind="error"
        title="Nem sikerült betölteni a statisztikákat"
        message={error}
      />
    );
  if (!stats)
    return (
      <div className={styles.loading}>
        <InlineLoading description="Tárolási adatok betöltése" status="active" />
      </div>
    );
  const redisTotal = stats.redis.keyspaceHits + stats.redis.keyspaceMisses;
  const hitRatio = redisTotal
    ? `${((stats.redis.keyspaceHits / redisTotal) * 100).toFixed(1)}%`
    : "—";
  const eventCacheTotal = stats.redis.publicEventCache.hits + stats.redis.publicEventCache.misses;
  const eventCacheHitRatio = eventCacheTotal
    ? `${((stats.redis.publicEventCache.hits / eventCacheTotal) * 100).toFixed(1)}%`
    : "—";
  return (
    <>
      <div className={styles.statGrid}>
        <div className={styles.statCard}>
          <span>PostgreSQL · események</span>
          <strong>{Number(stats.postgres.events).toLocaleString("hu-HU")}</strong>
          <small className={styles.muted}>DB: {stats.postgres.database}</small>
        </div>
        <div className={styles.statCard}>
          <span>Felhasználók / foglalások</span>
          <strong>
            {Number(stats.postgres.users).toLocaleString("hu-HU")} /{" "}
            {Number(stats.postgres.reservations).toLocaleString("hu-HU")}
          </strong>
          <small className={styles.muted}>PostgreSQL</small>
        </div>
        <div className={styles.statCard}>
          <span>Redis keyspace hit-ratio</span>
          <strong>{hitRatio}</strong>
          <small className={styles.muted}>
            {stats.redis.totalCommandsProcessed.toLocaleString("hu-HU")} parancs
          </small>
        </div>
        <div className={styles.statCard}>
          <span>Nyilvános esemény-cache</span>
          <strong>{eventCacheHitRatio}</strong>
          <small className={styles.muted}>
            {stats.redis.publicEventCache.hits} találat / {stats.redis.publicEventCache.misses}{" "}
            hiány · {stats.redis.publicEventCache.writes} írás ·{" "}
            {stats.redis.publicEventCache.invalidations} ürítés ·{" "}
            {stats.redis.publicEventCache.errors} hiba
          </small>
        </div>
        <div className={styles.statCard}>
          <span>MongoDB · eseményrészletek</span>
          <strong>{stats.mongodb.eventDetails}</strong>
          <small className={styles.muted}>Technikai riderek</small>
        </div>
        <div className={styles.statCard}>
          <span>MongoDB · értékelések</span>
          <strong>{stats.mongodb.reviews}</strong>
          <small className={styles.muted}>Vásárlói visszajelzések</small>
        </div>
      </div>
      <Section as="div" level={2} style={{ marginTop: 18 }} className={styles.panel}>
        <Heading>Tárolási válasz</Heading>
        <pre className={styles.jsonView}>{JSON.stringify(raw, null, 2)}</pre>
      </Section>
    </>
  );
}
