"use client";

import Link from "next/link";
import { signOut, useSession } from "next-auth/react";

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
              <span>{session.user.name}</span>
              <button className="button secondary nav-button" onClick={() => signOut({ callbackUrl: "/" })}>Kilépés</button>
            </>
          ) : status === "loading" ? (
            <span>...</span>
          ) : (
            <Link className="button nav-button" href="/login">Belépés</Link>
          )}
        </div>
      </div>
    </header>
  );
}
