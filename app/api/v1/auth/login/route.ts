import { z } from "zod";
import { apiProblem, apiResponse, parseJson } from "@/lib/api";
import { issueApiToken, verifyCredentials } from "@/lib/auth-utils";
import { ApiError } from "@/lib/utils/rfc9457Builder";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const parsed = loginSchema.safeParse(await parseJson(request));
    if (!parsed.success) {
      throw new ApiError(422, "Validation failed", "A valid email and password are required.", {
        errors: parsed.error.flatten().fieldErrors,
      });
    }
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
