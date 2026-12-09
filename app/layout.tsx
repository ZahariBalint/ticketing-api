import type { Metadata } from "next";
import { headers } from "next/headers";
import { Providers } from "@/app/providers";
import { SiteHeader } from "@/components/SiteHeader/SiteHeader";
import { Footer } from "@/components/Footer/Footer";
import "./carbon.scss";
import "./globals.scss";

export const metadata: Metadata = {
  title: "Ticketing — Live experiences, made easy",
  description: "Explore live events, book tickets and manage artist applications.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await headers();

  return (
    <html lang="hu">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="cds--g10">
        <Providers>
          <SiteHeader />
          <main>{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
