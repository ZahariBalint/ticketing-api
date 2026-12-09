export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  [extension: string]: unknown;
}

export function problem(
  status: number,
  title: string,
  detail: string,
  instance?: string,
  extensions: Record<string, unknown> = {},
): Response {
  const body: ProblemDetails = {
    type: `https://ticketing-api.local/errors/${status}`,
    title,
    status,
    detail,
    ...(instance ? { instance } : {}),
    ...extensions,
  };
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/problem+json; charset=utf-8",
    },
  });
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly title: string,
    message: string,
    public readonly extensions: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}
