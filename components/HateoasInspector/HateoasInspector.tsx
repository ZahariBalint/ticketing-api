"use client";
import styles from "./HateoasInspector.module.scss";
import { Tag } from "@carbon/react";

export function HateoasInspector({ data }: { data: unknown }) {
  const links =
    typeof data === "object" && data !== null && "_links" in data
      ? (data as { _links: Record<string, { href: string; method?: string }> })._links
      : {};
  return (
    <section className={styles.panel}>
      <h2>API / HATEOAS</h2>
      <p className={styles.muted}>Az erőforrásból elérhető műveletek és a HAL-reprezentáció.</p>
      <div className={styles.inlineActions} style={{ marginBottom: 14 }}>
        {Object.entries(links).map(([name, link]) => (
          <Tag key={name} type="blue" size="sm">
            {name} · {link.method || "GET"}
          </Tag>
        ))}
      </div>
      <pre className={styles.jsonView}>{JSON.stringify(data, null, 2)}</pre>
    </section>
  );
}
