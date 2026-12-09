import { randomInt } from "node:crypto";
import { z } from "zod";
import { ApiError } from "@/lib/utils/rfc9457Builder";

const searchResponseSchema = z.object({
  results: z.array(
    z.object({
      id: z.string(),
      urls: z.object({ regular: z.string().url() }),
      alt_description: z.string().nullable(),
      user: z.object({
        name: z.string(),
        links: z.object({ html: z.string().url() }),
      }),
      links: z.object({ html: z.string().url() }),
    }),
  ),
});

export async function findUnsplashEventImage(query: string) {
  const accessKey = process.env.UNSPLASH_ACCESS_KEY;
  if (!accessKey) {
    throw new ApiError(
      503,
      "Unsplash is not configured",
      "Set the UNSPLASH_ACCESS_KEY environment variable before creating events.",
    );
  }

  const params = new URLSearchParams({
    query,
    orientation: "landscape",
    per_page: "10",
  });
  let response: Response;
  try {
    response = await fetch(`https://api.unsplash.com/search/photos?${params}`, {
      headers: { Authorization: `Client-ID ${accessKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new ApiError(502, "Unsplash is unavailable", "The event image could not be fetched.");
  }

  if (!response.ok) {
    throw new ApiError(502, "Unsplash request failed", "The event image could not be fetched.");
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiError(502, "Invalid Unsplash response", "The event image could not be fetched.");
  }
  const parsed = searchResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(502, "Invalid Unsplash response", "The event image could not be fetched.");
  }
  if (!parsed.data.results.length) {
    throw new ApiError(422, "No Unsplash image found", "No image matched the event title.");
  }

  const photo = parsed.data.results[randomInt(parsed.data.results.length)];
  const trackingParams = "?utm_source=ticketing_api&utm_medium=referral";
  return {
    imageId: photo.id,
    imageUrl: photo.urls.regular,
    imageAlt: photo.alt_description,
    imageAuthor: photo.user.name,
    imageAuthorUrl: `${photo.user.links.html}${trackingParams}`,
    imagePageUrl: `${photo.links.html}${trackingParams}`,
  };
}
