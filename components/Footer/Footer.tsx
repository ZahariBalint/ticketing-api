import Link from "next/link";
import { Stack } from "@carbon/react";
import styles from "./Footer.module.scss";

export function Footer() {
  return (
    <footer className={styles.footer}>
      <Stack className={`shell ${styles.footerInner}`} orientation="horizontal" gap={6}>
        <span>Ticketing · Élő élmények, egyszerűen.</span>
        <Link href="/api/v1">REST API · HAL</Link>
      </Stack>
    </footer>
  );
}
