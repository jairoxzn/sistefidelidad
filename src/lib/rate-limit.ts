import { db } from "@/lib/prisma";
import { AppError } from "@/lib/errors";

/** Límite por ventana fija, persistido en PostgreSQL (válido en entornos serverless). */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<void> {
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO rate_limits AS r (key, count, window_start) VALUES (${key}, 1, now())
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN r.window_start < now() - make_interval(secs => ${windowSeconds}) THEN 1 ELSE r.count + 1 END,
      window_start = CASE WHEN r.window_start < now() - make_interval(secs => ${windowSeconds}) THEN now() ELSE r.window_start END
    RETURNING count`;
  if (rows[0].count > limit) {
    throw new AppError("RATE_LIMITED", "Demasiados intentos. Espere unos minutos e inténtelo de nuevo.");
  }
}
