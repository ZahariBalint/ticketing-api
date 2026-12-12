import bcrypt from "bcryptjs";
import { z } from "zod";
import { apiProblem, apiResponse, parseJson } from "@/lib/api";
import { query } from "@/lib/db/postgres";
import { ApiError } from "@/lib/utils/rfc9457Builder";
import { rateLimit, rateLimitClientAddress } from "@/lib/rate-limit";

const registerSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(72),
  name: z.string().trim().min(2).max(100),
  role: z.enum(["ROLE_USER", "ROLE_PERFORMER"]).default("ROLE_USER"),
});

export async function POST(request: Request) {
  try {
    const limited = await rateLimit(
      request,
      "register-ip",
      rateLimitClientAddress(request),
      5,
      60 * 60,
    );
    if (limited) return limited;

    const parsed = registerSchema.safeParse(await parseJson(request));
    if (!parsed.success) {
      throw new ApiError(422, "Validation failed", "The registration details are invalid.", {
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const result = await query(
      `INSERT INTO users (user_email, auth_secret, full_name, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, user_email AS email, full_name AS name, role, created_at AS "createdAt"`,
      [parsed.data.email.toLowerCase(), passwordHash, parsed.data.name, parsed.data.role],
    );
    const user = result.rows[0];
    return apiResponse(
      request,
      {
        ...user,
        _links: {
          self: { href: "/api/v1/auth/me" },
          login: { href: "/api/v1/auth/login", method: "POST" },
        },
      },
      201,
      "postgres",
      { Location: "/api/v1/auth/me" },
    );
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      return apiProblem(
        request,
        new ApiError(
          409,
          "Account already exists",
          "An account with this email is already registered.",
        ),
      );
    }
    return apiProblem(request, error);
  }
}
