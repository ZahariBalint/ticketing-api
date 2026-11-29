import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import Facebook from "next-auth/providers/facebook";
import type { NextAuthConfig } from "next-auth";
import { z } from "zod";
import { upsertOAuthUser, verifyCredentials } from "@/lib/auth-utils";

const providers: NextAuthConfig["providers"] = [
  Credentials({
    name: "Email és jelszó",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Jelszó", type: "password" },
    },
    async authorize(credentials) {
      const parsed = z
        .object({ email: z.string().email(), password: z.string().min(1) })
        .safeParse(credentials);
      if (!parsed.success) return null;
      return verifyCredentials(parsed.data.email, parsed.data.password);
    },
  }),
];

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  providers.push(
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  );
}
if (process.env.FACEBOOK_CLIENT_ID && process.env.FACEBOOK_CLIENT_SECRET) {
  providers.push(
    Facebook({
      clientId: process.env.FACEBOOK_CLIENT_ID,
      clientSecret: process.env.FACEBOOK_CLIENT_SECRET,
    }),
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  secret: process.env.AUTH_SECRET,
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  callbacks: {
    async signIn({ user, account }) {
      if (account && account.provider !== "credentials") {
        if (!user.email) return false;
        const linkedUser = await upsertOAuthUser(user.email, user.name || user.email);
        user.id = String(linkedUser.id);
        user.role = linkedUser.role;
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub && token.role) {
        session.user.id = token.sub;
        session.user.role = token.role as "ROLE_USER" | "ROLE_PERFORMER" | "ROLE_ADMIN";
      }
      return session;
    },
  },
});
