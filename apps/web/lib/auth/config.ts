// apps/web/lib/auth/config.ts
import { NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authorizeCredentials } from "@/lib/auth/credentials";
import { authJsLogger } from "@/lib/auth/authjs-logger";

export const authConfig = {
  trustHost: true, // Required so session/signin fetches get JSON; avoid "Unexpected token '<'" when host is inferred
  logger: authJsLogger,
  session: {
    strategy: "jwt" as const,
  },
  pages: {
    signIn: "/auth/signin",
    error: "/auth/error",
  },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        return authorizeCredentials(credentials);
      },
    }),
    // Add OAuth providers here as needed
    // Google({
    //   clientId: env.GOOGLE_CLIENT_ID,
    //   clientSecret: env.GOOGLE_CLIENT_SECRET,
    // }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        const role = (user as { role?: import("#prisma").UserRole }).role;
        token.role =
          role ?? token.role ?? ("USER" as import("#prisma").UserRole);
      }

      // Handle session updates (e.g., role changes)
      if (trigger === "update" && session) {
        if (session.role) token.role = session.role;
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as import("#prisma").UserRole;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
