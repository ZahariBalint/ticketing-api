import type { Metadata } from "next";
import { Providers } from "@/app/providers";
import { SiteHeader } from "@/components/SiteHeader/SiteHeader";
import { Footer } from "@/components/Footer/Footer";
import "./carbon.scss";
import "./globals.scss";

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
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
