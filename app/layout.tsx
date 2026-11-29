import type { Metadata } from "next";
import Link from "next/link";
import { Providers } from "@/app/providers";
import { SiteHeader } from "@/components/SiteHeader/SiteHeader";
import "./carbon.scss";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ticketing — Live experiences, made easy",
  description: "Explore live events, book tickets and manage artist applications.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="hu">
      <body className="cds--g10">
        <Providers>
          <SiteHeader />
          <main>{children}</main>
          <footer className="footer">
            <div className="shell footer-inner">
              <span>Ticketing · Élő élmények, egyszerűen.</span>
              <Link href="/api/v1">REST API · HAL</Link>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
