import type { HalLinks } from "@/lib/types";

export function hal<T extends Record<string, unknown>>(resource: T, links: HalLinks) {
  return { ...resource, _links: links };
}

export function collectionLink(href = "/api/v1/events") {
  return { collection: { href } };
}
