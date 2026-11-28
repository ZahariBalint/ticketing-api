import "next-auth";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    role: "ROLE_USER" | "ROLE_PERFORMER" | "ROLE_ADMIN";
  }

  interface Session {
    user: {
      id: string;
      role: "ROLE_USER" | "ROLE_PERFORMER" | "ROLE_ADMIN";
    } & NonNullable<DefaultSession["user"]>;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: "ROLE_USER" | "ROLE_PERFORMER" | "ROLE_ADMIN";
  }
}
