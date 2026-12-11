import type { Metadata } from "next";
import { Heading, Section } from "@carbon/react";
import { SwaggerClient } from "@/components/ApiDocumentation/SwaggerClient";

export const metadata: Metadata = {
  title: "Ticketing API documentation",
};

export default function ApiDocumentationPage() {
  return (
    <Section level={1}>
      <Heading>Ticketing API documentation</Heading>
      <SwaggerClient />
    </Section>
  );
}
