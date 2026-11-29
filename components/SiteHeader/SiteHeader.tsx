"use client";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { ArrowRight, Logout } from "@carbon/icons-react";
import { Button } from "@carbon/react";
import styles from "./SiteHeader.module.scss";

export function SiteHeader() {
  const { data: session, status } = useSession();
  const role = session?.user?.role;

  return (
    <header className={styles.siteHeader}>
      <div className={`shell ${styles.nav}`}>
        <Link className={styles.brand} href="/">
          <span className={styles.brandMark}>T</span>
          ticketing
        </Link>
        <nav className={styles.navLinks} aria-label="Fő navigáció">
          <Link href="/">Események</Link>
          {role === "ROLE_PERFORMER" && (
            <Link className={styles.optional} href="/performer">
              Előadóknak
            </Link>
          )}
          {role === "ROLE_ADMIN" && (
            <Link className={styles.optional} href="/admin">
              Admin
            </Link>
          )}
        </nav>
        <div className={styles.navUser}>
          {status === "authenticated" ? (
            <>
              <span className={styles.navUserName}>{session.user.name}</span>
              <Button
                className={styles.headerButton}
                kind="ghost"
                renderIcon={Logout}
                size="sm"
                onClick={() => signOut({ callbackUrl: "/" })}
              >
                Kilépés
              </Button>
            </>
          ) : status === "loading" ? (
            <span>...</span>
          ) : (
            <Button
              className={styles.headerButton}
              as={Link}
              href="/login"
              kind="primary"
              renderIcon={ArrowRight}
              size="sm"
            >
              Belépés
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
