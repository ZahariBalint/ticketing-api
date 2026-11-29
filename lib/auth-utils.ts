import "server-only";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { auth } from "@/auth";
import { ApiError } from "@/lib/utils/rfc9457Builder";
import type { AuthenticatedUser, UserRole } from "@/lib/types";
import { query } from "@/lib/db/postgres";

function jwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters.");
  }
  return new TextEncoder().encode(secret);
}

export async function issueApiToken(user: AuthenticatedUser): Promise<string> {
  return new SignJWT({ email: user.email, name: user.name, role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(jwtSecret());
}

export async function verifyApiToken(token: string): Promise<AuthenticatedUser> {
  try {
    const { payload } = await jwtVerify(token, jwtSecret());
    const role = payload.role;
    if (
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      !["ROLE_USER", "ROLE_PERFORMER", "ROLE_ADMIN"].includes(String(role))
    ) {
      throw new Error("Invalid token claims.");
    }
    return {
      id: Number(payload.sub),
      email: payload.email,
      name: payload.name,
      role: role as UserRole,
    };
  } catch {
    throw new ApiError(401, "Unauthorized", "The bearer token is invalid or has expired.");
  }
}

export async function getRequestUser(
  request: Request,
  allowSession = false,
): Promise<AuthenticatedUser> {
  const authorization = request.headers.get("authorization");
  if (authorization) {
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (!match) throw new ApiError(401, "Unauthorized", "Use an Authorization: Bearer token.");
    return verifyApiToken(match[1]);
  }
  if (allowSession) {
    const session = await auth();
    if (session?.user?.id && session.user.email && session.user.role) {
      return {
        id: Number(session.user.id),
        email: session.user.email,
        name: session.user.name || session.user.email,
        role: session.user.role,
      };
    }
  }
  throw new ApiError(401, "Unauthorized", "A valid bearer token is required.");
}

export async function requireRole(request: Request, roles: UserRole[]): Promise<AuthenticatedUser> {
  const user = await getRequestUser(request);
  if (!roles.includes(user.role)) {
    throw new ApiError(403, "Forbidden", `This operation requires one of: ${roles.join(", ")}.`);
  }
  return user;
}

export async function getOptionalRequestUser(request: Request): Promise<AuthenticatedUser | null> {
  if (request.headers.has("authorization")) return getRequestUser(request);
  const session = await auth();
  if (!session?.user?.id || !session.user.email || !session.user.role) return null;
  return {
    id: Number(session.user.id),
    email: session.user.email,
    name: session.user.name || session.user.email,
    role: session.user.role,
  };
}

export async function verifyCredentials(email: string, password: string) {
  const result = await query<{
    id: string;
    user_email: string;
    auth_secret: string | null;
    full_name: string;
    role: UserRole;
  }>("SELECT id, user_email, auth_secret, full_name, role FROM users WHERE user_email = $1", [
    email.toLowerCase(),
  ]);
  const user = result.rows[0];
  if (!user?.auth_secret || !(await bcrypt.compare(password, user.auth_secret))) return null;
  return {
    id: user.id,
    email: user.user_email,
    name: user.full_name,
    role: user.role,
  };
}

export async function upsertOAuthUser(email: string, name: string) {
  const result = await query<{
    id: string;
    user_email: string;
    full_name: string;
    role: UserRole;
  }>(
    `INSERT INTO users (user_email, full_name, role)
     VALUES ($1, $2, 'ROLE_USER')
     ON CONFLICT (user_email) DO UPDATE SET full_name = EXCLUDED.full_name
     RETURNING id, user_email, full_name, role`,
    [email.toLowerCase(), name],
  );
  return {
    id: result.rows[0].id,
    email: result.rows[0].user_email,
    name: result.rows[0].full_name,
    role: result.rows[0].role,
  };
}

export function isUserRole(value: unknown): value is UserRole {
  return value === "ROLE_USER" || value === "ROLE_PERFORMER" || value === "ROLE_ADMIN";
}

export async function getSessionUser() {
  const session = await auth();
  if (!session?.user?.id || !session.user.role || !isUserRole(session.user.role)) return null;
  return session.user;
}
