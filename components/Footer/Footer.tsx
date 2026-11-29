import Link from "next/link";
import styles from "./Footer.module.scss";

export function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={`shell ${styles.footerInner}`}>
        <span>Ticketing · Élő élmények, egyszerűen.</span>
        <Link href="/api/v1">REST API · HAL</Link>
      </div>
    </footer>
  );
}
