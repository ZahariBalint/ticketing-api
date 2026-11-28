import { apiProblem, apiResponse } from "@/lib/api";
import { getRequestUser } from "@/lib/auth-utils";

export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request);
    return apiResponse(
      request,
      {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        _links: {
          self: { href: "/api/v1/auth/me" },
          root: { href: "/api/v1" },
        },
      },
      200,
      "postgres",
      { "Cache-Control": "no-store" },
    );
  } catch (error) {
    return apiProblem(request, error);
  }
}
