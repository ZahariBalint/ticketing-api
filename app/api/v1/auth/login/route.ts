import { z } from "zod";
import { apiProblem, apiResponse, parseJson } from "@/lib/api";
import { issueApiToken, verifyCredentials } from "@/lib/auth-utils";
import { ApiError } from "@/lib/utils/rfc9457Builder";
import { rateLimit, rateLimitClientAddress } from "@/lib/rate-limit";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const ipLimit = await rateLimit(
      request,
      "login-ip",
      rateLimitClientAddress(request),
      15,
      15 * 60,
    );
    if (ipLimit) return ipLimit;

    const parsed = loginSchema.safeParse(await parseJson(request));
    if (!parsed.success) {
      throw new ApiError(422, "Validation failed", "A valid email and password are required.", {
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const emailLimit = await rateLimit(
      request,
      "login-email",
      parsed.data.email.toLowerCase(),
      8,
      15 * 60,
    );
    if (emailLimit) return emailLimit;

    const user = await verifyCredentials(parsed.data.email, parsed.data.password);
    if (!user)
      throw new ApiError(401, "Invalid credentials", "The email or password is incorrect.");
    const token = await issueApiToken({
      id: Number(user.id),
      email: user.email,
      name: user.name,
      role: user.role,
    });
    return apiResponse(
      request,
      {
        accessToken: token,
        tokenType: "Bearer",
        expiresIn: 3600,
        user: { id: Number(user.id), email: user.email, name: user.name, role: user.role },
        _links: { self: { href: "/api/v1/auth/login" }, profile: { href: "/api/v1/auth/me" } },
      },
      200,
      "postgres",
      { "Cache-Control": "no-store" },
    );
  } catch (error) {
    return apiProblem(request, error);
  }
}
