"use client";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { ArrowRight, Logout } from "@carbon/icons-react";
import { Button, Stack } from "@carbon/react";
import styles from "./SiteHeader.module.scss";

export function SiteHeader() {
  const { data: session, status } = useSession();
  const role = session?.user?.role;

  return (
    <header className={styles.siteHeader}>
      <Stack className={`shell ${styles.nav}`} orientation="horizontal" gap="var(--nav-gap)">
        <Link className={styles.brand} href="/">
          <span className={styles.brandMark}>T</span>
          ticketing
        </Link>
        <Stack
          as="nav"
          className={styles.navLinks}
          orientation="horizontal"
          gap="var(--nav-link-gap)"
          aria-label="Fő navigáció"
        >
          <Link href="/">Főoldal</Link>
          <Link href="/events">Összes esemény</Link>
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
        </Stack>
        <Stack className={styles.navUser} orientation="horizontal" gap={4}>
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
        </Stack>
      </Stack>
    </header>
  );
}
