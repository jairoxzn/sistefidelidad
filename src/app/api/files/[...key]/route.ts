import { getObject, storageConfigured } from "@/lib/storage";

const KEY = /^tenants\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(png|jpg|webp)$/;

/** Sirve logos e imágenes de recompensas (contenido público) desde un bucket privado. */
export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/");
  if (!storageConfigured() || !KEY.test(key)) return new Response("No encontrado", { status: 404 });
  try {
    const object = await getObject(key);
    return new Response(object.Body!.transformToWebStream(), {
      headers: {
        "Content-Type": object.ContentType ?? "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("No encontrado", { status: 404 });
  }
}
