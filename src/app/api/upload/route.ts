import { NextResponse } from "next/server";
import { can } from "@/lib/context";
import { rateLimit } from "@/lib/rate-limit";
import { detectImage, putImage, storageConfigured, toWebp } from "@/lib/storage";
import { getCurrentUser, requireStaff } from "@/lib/tenant-context";

const MAX_BYTES = 2 * 1024 * 1024;
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  // Protección CSRF: solo se aceptan envíos desde el mismo origen.
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.headers.get("host")) return fail("Origen no permitido", 403);
  if (!(await getCurrentUser())) return fail("Inicie sesión", 401);
  const { ctx } = await requireStaff();
  if (!can(ctx, "settings.manage") && !can(ctx, "rewards.manage")) return fail("No tiene permiso", 403);
  if (!storageConfigured()) return fail("El almacenamiento de imágenes no está configurado. Use una URL https.", 503);
  try {
    await rateLimit(`upload:${ctx.tenantId}`, 40, 3600);
  } catch {
    return fail("Demasiadas subidas. Espere unos minutos.", 429);
  }

  const file = (await request.formData()).get("file");
  if (!(file instanceof File)) return fail("Falta el archivo", 400);
  if (file.size > MAX_BYTES) return fail("La imagen no debe superar 2 MB", 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!detectImage(bytes)) return fail("Solo se admiten imágenes PNG, JPG o WebP", 415);

  let webp: Buffer;
  try {
    webp = await toWebp(bytes);
  } catch {
    return fail("No se pudo procesar la imagen. Revise que no esté dañada o sea demasiado grande.", 415);
  }

  try {
    return NextResponse.json({ url: await putImage(ctx.tenantId, webp) });
  } catch (error) {
    console.error("Fallo al subir a Vercel Blob", error);
    return fail("El almacenamiento rechazó la subida. Revise la configuración.", 502);
  }
}
