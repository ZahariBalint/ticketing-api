import type { Metadata } from "next";
import { SwaggerClient } from "@/components/ApiDocumentation/SwaggerClient";

export const metadata: Metadata = {
  title: "Ticketing API documentation",
};

export default function ApiDocumentationPage() {
  return (
    <section>
      <h1>Ticketing API documentation</h1>
      <SwaggerClient />
    </section>
  );
}
