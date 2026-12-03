/** Imágenes en Vercel Blob (almacén público). Opcional: sin él se admiten URLs https. */
import { put } from "@vercel/blob";
import { randomUUID } from "node:crypto";
import sharp from "sharp";

export const storageConfigured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

/** Tipo real según los primeros bytes: no se confía en el nombre ni en la cabecera. */
export function detectImage(bytes: Uint8Array): { ext: string; type: string } | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return { ext: "png", type: "image/png" };
  if (starts(0xff, 0xd8, 0xff)) return { ext: "jpg", type: "image/jpeg" };
  if (starts(0x52, 0x49, 0x46, 0x46) && Buffer.from(bytes.slice(8, 12)).toString() === "WEBP") return { ext: "webp", type: "image/webp" };
  return null;
}

/** Lado mayor de la imagen guardada: de sobra para portadas en pantallas de alta densidad. */
export const MAX_SIDE = 1600;

/**
 * Convierte a WebP, reduce las imágenes muy grandes, aplica la orientación de la
 * cámara y descarta los metadatos (una foto puede llevar la ubicación GPS).
 * Lanza un error si el archivo está dañado o tiene demasiados píxeles.
 */
export function toWebp(bytes: Uint8Array): Promise<Buffer> {
  return sharp(bytes, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
}

/** Guarda una imagen ya convertida con `toWebp` y devuelve su URL pública. */
export async function putImage(tenantId: string, webp: Buffer) {
  const { url } = await put(`tenants/${tenantId}/${randomUUID()}.webp`, webp, {
    access: "public",
    contentType: "image/webp",
    // El nombre es único: el contenido de una URL nunca cambia.
    cacheControlMaxAge: 31_536_000,
  });
  return url;
}
