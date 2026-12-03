import { writeFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { buildCardView } from "@/modules/portal/card";
import { isUploadedImage, loadBrandImage, renderCardPdf, type CardPdfInput } from "@/modules/portal/card-pdf";

const view = buildCardView({
  programType: "HYBRID", pointsLabel: "puntos", balance: 41, memberNumber: 42, customerName: "Rosa Quispe Ñahui",
  tier: "Silver", visits: { done: 2, total: 5, prize: "Tu bebida favorita" }, rewards: [], lastBranch: "Miraflores",
});

const input: CardPdfInput = {
  view, tradeName: "LiquorFlow", programName: "Club LiquorFlow", primaryColor: "#c81e32", secondaryColor: "#f59e0b",
  qrText: "LH1:prueba", logo: null, cover: null, issuedOn: "03 dic. 2026",
};

describe("tarjeta en PDF", () => {
  it("genera una página con sellos, foto y logotipo", async () => {
    const png = await sharp({ create: { width: 120, height: 120, channels: 3, background: "#2a7" } }).png().toBuffer();
    const bytes = await renderCardPdf({ ...input, logo: png, cover: png });
    // PDF de muestra para revisarlo a ojo si se pide.
    if (process.env.CARD_PDF_OUT) writeFileSync(process.env.CARD_PDF_OUT, bytes);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getTitle()).toBe("Tarjeta LiquorFlow 0042");
  });

  it("no falla con nombres muy largos o caracteres que la fuente no tiene", async () => {
    const odd = { ...input, tradeName: "🍷 Bodega Ünica 東京 ".repeat(5), view: { ...view, stamps: null, progress: 3 } };
    await expect(renderCardPdf(odd)).resolves.toBeInstanceOf(Uint8Array);
  });

  it("solo descarga imágenes de nuestro almacén", async () => {
    expect(isUploadedImage("https://abc.public.blob.vercel-storage.com/tenants/x/y.webp")).toBe(true);
    for (const url of [
      "http://abc.public.blob.vercel-storage.com/a.webp",
      "https://ejemplo.com/a.png",
      "https://169.254.169.254/latest/meta-data",
      "https://abc.public.blob.vercel-storage.com.atacante.com/a.png",
      "no es una url",
      null,
    ]) {
      expect(isUploadedImage(url), String(url)).toBe(false);
    }
    await expect(loadBrandImage("https://ejemplo.com/a.png", 10, 10, "cover")).resolves.toBeNull();
  });
});
