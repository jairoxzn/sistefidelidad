import { put } from "@vercel/blob";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { detectImage, MAX_SIDE, putImage, toWebp } from "@/lib/storage";

vi.mock("@vercel/blob", () => ({ put: vi.fn(async (path: string) => ({ url: `https://almacen.public.blob.vercel-storage.com/${path}` })) }));

const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 4, background: { r: 200, g: 30, b: 50, alpha: 0.5 } } });

describe("conversión de imágenes a WebP", () => {
  it("convierte PNG, conserva la transparencia y no agranda", async () => {
    const out = await toWebp(await picture(300, 200).png().toBuffer());
    expect(detectImage(out)?.ext).toBe("webp");
    expect(await sharp(out).metadata()).toMatchObject({ format: "webp", width: 300, height: 200, hasAlpha: true });
  });

  it("reduce las grandes, aplica la orientación y quita los metadatos", async () => {
    // Foto apaisada marcada "girar 90°", como la de un teléfono en vertical.
    const photo = await picture(2400, 1200).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const meta = await sharp(await toWebp(photo)).metadata();
    expect([meta.width, meta.height]).toEqual([MAX_SIDE / 2, MAX_SIDE]);
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
  });

  it("rechaza un archivo dañado aunque empiece como una imagen", async () => {
    await expect(toWebp(Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]))).rejects.toThrow();
  });

  it("sube como WebP público y devuelve la URL https", async () => {
    const url = await putImage("empresa-1", await toWebp(await picture(50, 50).png().toBuffer()));
    expect(url).toMatch(/^https:\/\/.+\/tenants\/empresa-1\/[0-9a-f-]{36}\.webp$/);
    expect(put).toHaveBeenCalledWith(expect.stringMatching(/\.webp$/), expect.any(Buffer),
      expect.objectContaining({ access: "public", contentType: "image/webp" }));
  });
});
