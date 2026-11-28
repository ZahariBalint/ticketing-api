import { apiProblem, apiResponse } from "@/lib/api";
import { getRequestUser, issueApiToken } from "@/lib/auth-utils";

export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request, true);
    const token = await issueApiToken(user);
    return apiResponse(
      request,
      { accessToken: token, tokenType: "Bearer", expiresIn: 3600 },
      200,
      "none",
      { "Cache-Control": "no-store" },
    );
  } catch (error) {
    return apiProblem(request, error);
  }
}
