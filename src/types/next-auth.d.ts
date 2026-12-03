import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    kind?: "staff" | "customer";
    sessionVersion?: number;
    tenantId?: string;
  }
  interface Session {
    user: {
      id: string;
      kind: "staff" | "customer";
      sessionVersion: number;
      tenantId?: string;
    } & DefaultSession["user"];
  }
}
