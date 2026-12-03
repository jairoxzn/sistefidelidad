import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";
import { AppError } from "@/lib/errors";

export type ActionResult<T = unknown> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/** Valida en el servidor, ejecuta y convierte errores en respuestas seguras. */
export async function runAction<S extends z.ZodType, T>(
  schema: S,
  input: unknown,
  handler: (data: z.output<S>) => Promise<T>,
  message?: string,
): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path.join(".")] ??= issue.message;
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos", fieldErrors };
  }
  try {
    const data = await handler(parsed.data);
    revalidatePath("/", "layout");
    return { ok: true, data, message };
  } catch (error) {
    unstable_rethrow(error); // redirect() y notFound() de Next
    if (error instanceof AppError) return { ok: false, error: error.message };
    console.error("Error no controlado en una acción", error);
    return { ok: false, error: "Ocurrió un error inesperado. Inténtelo de nuevo." };
  }
}
