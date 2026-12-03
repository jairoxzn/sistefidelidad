import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { AppError } from "@/lib/errors";
import { clientIpFrom } from "@/lib/request-ip";
import { loginSchema, portalLoginSchema } from "@/lib/validations/auth";
import { authenticateUser } from "@/modules/auth/service";
import { authenticateCustomer } from "@/modules/portal/service";

class LoginError extends CredentialsSignin {
  constructor(message: string) {
    super();
    this.code = message;
  }
}

const rethrow = (error: unknown): never => {
  if (error instanceof AppError) throw new LoginError(error.message);
  throw error;
};

/**
 * Auth.js con sesión JWT en cookie HttpOnly + SameSite (Secure bajo HTTPS).
 * En cada petición se revalida contra la base (estado y sessionVersion).
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  pages: { signIn: "/login" },
  trustHost: true,
  providers: [
    Credentials({
      id: "staff",
      credentials: { email: {}, password: {} },
      async authorize(raw, request) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const user = await authenticateUser(parsed.data.email, parsed.data.password, clientIpFrom(request.headers)).catch(rethrow);
        return user ? { id: user.id, name: user.name, email: user.email, kind: "staff", sessionVersion: user.sessionVersion } : null;
      },
    }),
    Credentials({
      id: "customer",
      credentials: { slug: {}, phone: {}, password: {} },
      async authorize(raw, request) {
        const parsed = portalLoginSchema.safeParse(raw);
        if (!parsed.success || typeof raw.slug !== "string") return null;
        const found = await authenticateCustomer(raw.slug, parsed.data.phone, parsed.data.password, clientIpFrom(request.headers)).catch(rethrow);
        if (!found) return null;
        return {
          id: found.customer.id,
          name: `${found.customer.firstName} ${found.customer.lastName}`,
          kind: "customer",
          sessionVersion: found.customer.portalSessionVersion,
          tenantId: found.tenant.id,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.kind = user.kind;
        token.sessionVersion = user.sessionVersion;
        token.tenantId = user.tenantId;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.sub!;
      session.user.kind = token.kind as "staff" | "customer";
      session.user.sessionVersion = token.sessionVersion as number;
      session.user.tenantId = token.tenantId as string | undefined;
      return session;
    },
  },
});
