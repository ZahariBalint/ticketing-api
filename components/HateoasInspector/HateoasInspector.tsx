"use client";
import styles from "./HateoasInspector.module.scss";
import { Heading, Section, Stack, Tag } from "@carbon/react";

export function HateoasInspector({ data }: { data: unknown }) {
  const links =
    typeof data === "object" && data !== null && "_links" in data
      ? (data as { _links: Record<string, { href: string; method?: string }> })._links
      : {};
  return (
    <Section className={styles.panel}>
      <Heading>API / HATEOAS</Heading>
      <p className={styles.muted}>Az erőforrásból elérhető műveletek és a HAL-reprezentáció.</p>
      <Stack
        className={styles.inlineActions}
        orientation="horizontal"
        gap={3}
        style={{ marginBottom: 14 }}
      >
        {Object.entries(links).map(([name, link]) => (
          <Tag key={name} type="blue" size="sm">
            {name} · {link.method || "GET"}
          </Tag>
        ))}
      </Stack>
      <pre className={styles.jsonView}>{JSON.stringify(data, null, 2)}</pre>
    </Section>
  );
}
