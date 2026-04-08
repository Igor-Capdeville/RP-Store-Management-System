import NextAuth from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email: string;
      role: "NONE" | "EMPLOYEE" | "MANAGER" | "ADMIN";
    };
  }
}

declare module "next-auth" {
  interface JWT {
    userId: string;
    email: string;
    role: "NONE" | "EMPLOYEE" | "MANAGER" | "ADMIN";
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    Credentials({
      name: "Email & Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const email = credentials.email as string;
        const password = credentials.password as string;

        const user = await prisma.user.findUnique({
          where: { email },
        });

        if (!user || !user.passwordHash) {
          return null;
        }

        if (user.disabled) {
          return null;
        }

        const isValid = await bcrypt.compare(password, user.passwordHash);
        if (!isValid) {
          return null;
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === "google") {
        const email = user.email;
        if (!email) return false;

        const existingUser = await prisma.user.findUnique({
          where: { email },
        });

        if (existingUser?.disabled) {
          return false;
        }

        if (!existingUser) {
          // Upsert on first Google sign-in — role defaults to NONE via schema default
          await prisma.user.create({
            data: {
              email,
              name: user.name ?? null,
              image: user.image ?? null,
              role: "NONE",
            },
          });
        }
      }

      if (account?.provider === "credentials") {
        const email = user.email;
        if (!email) return false;

        const dbUser = await prisma.user.findUnique({ where: { email } });
        if (dbUser?.disabled) return false;
      }

      return true;
    },

    async jwt({ token, user }) {
      if (user) {
        token.userId = user.id as string;
        token.email = user.email as string;
      }

      // Always refresh role from DB on every token refresh
      if (token.email) {
        const dbUser = await prisma.user.findUnique({
          where: { email: token.email as string },
          select: { id: true, role: true, disabled: true },
        });

        if (dbUser) {
          token.userId = dbUser.id;
          token.role = dbUser.role as "NONE" | "EMPLOYEE" | "MANAGER" | "ADMIN";
        }
      }

      return token;
    },

    async session({ session, token }) {
      (session.user as unknown as {
        id: string;
        email: string;
        role: "NONE" | "EMPLOYEE" | "MANAGER" | "ADMIN";
      }) = {
        id: token.userId as string,
        email: token.email as string,
        role: (token.role as "NONE" | "EMPLOYEE" | "MANAGER" | "ADMIN") ?? "NONE",
      };
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
});
