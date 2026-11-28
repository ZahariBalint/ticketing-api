export type UserRole = "ROLE_USER" | "ROLE_PERFORMER" | "ROLE_ADMIN";

export interface AuthenticatedUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
}

export interface HalLink {
  href: string;
  title?: string;
  method?: string;
  type?: string;
}

export type HalLinks = Record<string, HalLink | HalLink[]>;
