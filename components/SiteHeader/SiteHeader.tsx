"use client";
import "./SiteHeader.module.scss";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { ArrowRight, Logout } from "@carbon/icons-react";
import { Button } from "@carbon/react";

export function SiteHeader() {
  const { data: session, status } = useSession();
  const role = session?.user?.role;

  return (
    <header className="site-header">
      <div className="shell nav">
        <Link className="brand" href="/">
          <span className="brand-mark">T</span>
          ticketing
        </Link>
        <nav className="nav-links" aria-label="Fő navigáció">
          <Link href="/">Események</Link>
          {role === "ROLE_PERFORMER" && <Link className="optional" href="/performer">Előadóknak</Link>}
          {role === "ROLE_ADMIN" && <Link className="optional" href="/admin">Admin</Link>}
        </nav>
        <div className="nav-user">
          {status === "authenticated" ? (
            <>
              <span className="nav-user-name">{session.user.name}</span>
              <Button kind="ghost" renderIcon={Logout} size="sm" onClick={() => signOut({ callbackUrl: "/" })}>Kilépés</Button>
            </>
          ) : status === "loading" ? (
            <span>...</span>
          ) : (
            <Button as={Link} href="/login" kind="primary" renderIcon={ArrowRight} size="sm">Belépés</Button>
          )}
        </div>
      </div>
    </header>
  );
}
