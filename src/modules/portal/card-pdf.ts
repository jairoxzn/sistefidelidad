/** Tarjeta digital en PDF, con el mismo contenido que la de pantalla. */
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFImage } from "pdf-lib";
import QRCode from "qrcode";
import sharp from "sharp";
import { readableOn } from "@/lib/utils/color";
import type { CardView } from "@/modules/portal/card";

const PAGE_W = 340;
const MARGIN = 16;
const CARD_W = PAGE_W - MARGIN * 2;
const PAD = 18;
const HEADER_H = 74;
const BANNER_H = 94;
const ROW_H = 34;
const QR_BOX = 170;

/**
 * Solo se descargan imágenes subidas a nuestro almacén: pedir desde el servidor
 * una URL cualquiera escrita por un usuario permitiría sondear redes internas.
 */
export function isUploadedImage(url: string | null): url is string {
  if (!url) return false;
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}

/** PNG recortado al tamaño pedido (pdf-lib no admite WebP). Null si no se puede usar. */
export async function loadBrandImage(url: string | null, width: number, height: number, fit: "cover" | "contain") {
  if (!isUploadedImage(url)) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5_000), redirect: "error" });
    if (!response.ok) return null;
    return await sharp(Buffer.from(await response.arrayBuffer()))
      .resize(width * 3, height * 3, { fit, background: "#ffffff" })
      .flatten({ background: "#ffffff" })
      .png()
      .toBuffer();
  } catch {
    return null;
  }
}

export const brandImageSizes = { logo: { width: 40, height: 40 }, cover: { width: CARD_W, height: BANNER_H } };

const color = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return rgb(r, g, b);
};

/** Las fuentes estándar solo cubren caracteres latinos: el resto se sustituye. */
function printable(font: PDFFont, text: string) {
  return [...text.replace(/\s+/g, " ")]
    .map((char) => {
      try {
        font.encodeText(char);
        return char;
      } catch {
        return "?";
      }
    })
    .join("");
}

function fit(font: PDFFont, text: string, size: number, maxWidth: number) {
  let value = printable(font, text);
  if (font.widthOfTextAtSize(value, size) <= maxWidth) return value;
  while (value && font.widthOfTextAtSize(`${value}…`, size) > maxWidth) value = value.slice(0, -1);
  return `${value}…`;
}

const roundedPath = (w: number, h: number, r: number) =>
  `M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`;

export type CardPdfInput = {
  view: CardView;
  tradeName: string;
  programName: string;
  primaryColor: string;
  secondaryColor: string;
  qrText: string;
  logo: Buffer | null;
  cover: Buffer | null;
  issuedOn: string;
};

export async function renderCardPdf(input: CardPdfInput): Promise<Uint8Array> {
  const { view } = input;
  const rows = Math.ceil(view.fields.length / 2);
  const cardH = HEADER_H + BANNER_H + 14 + rows * ROW_H + 12 + QR_BOX + 20;
  const pageH = cardH + MARGIN * 2 + 30;

  const pdf = await PDFDocument.create();
  pdf.setTitle(`Tarjeta ${input.tradeName} ${view.memberNumber}`);
  const page = pdf.addPage([PAGE_W, pageH]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const embed = async (png: Buffer | null): Promise<PDFImage | null> => (png ? pdf.embedPng(png) : null);
  const [logo, cover] = await Promise.all([embed(input.logo), embed(input.cover)]);

  const white = rgb(1, 1, 1);
  const black = rgb(0, 0, 0);
  const ink = color(readableOn(input.primaryColor));
  // Todas las posiciones se miden desde arriba.
  const y = (top: number) => pageH - top;
  const box = (x: number, top: number, w: number, h: number, r: number, fill = white, opacity = 1) =>
    page.drawSvgPath(roundedPath(w, h, r), { x, y: y(top), color: fill, opacity, borderWidth: 0 });
  const text = (value: string, x: number, top: number, size: number, font: PDFFont, fill = ink) =>
    page.drawText(value, { x, y: y(top), size, font, color: fill });
  const textRight = (value: string, right: number, top: number, size: number, font: PDFFont) =>
    text(value, right - font.widthOfTextAtSize(value, size), top, size, font);

  const left = MARGIN + PAD;
  const right = PAGE_W - MARGIN - PAD;
  box(MARGIN, MARGIN, CARD_W, cardH, 20, color(input.primaryColor));

  // Cabecera
  box(left, MARGIN + 17, 40, 40, 10);
  if (logo) {
    page.drawImage(logo, { x: left + 4, y: y(MARGIN + 53), width: 32, height: 32 });
  } else {
    const initial = printable(bold, input.tradeName.charAt(0).toUpperCase());
    text(initial, left + 20 - bold.widthOfTextAtSize(initial, 18) / 2, MARGIN + 43, 18, bold, color("#1a1a1b"));
  }
  const counterValue = printable(bold, view.counter.value);
  const counterLabel = fit(bold, view.counter.label.toUpperCase(), 7, 80);
  const counterW = Math.max(bold.widthOfTextAtSize(counterValue, 20), bold.widthOfTextAtSize(counterLabel, 7));
  textRight(counterLabel, right, MARGIN + 28, 7, bold);
  textRight(counterValue, right, MARGIN + 50, 20, bold);
  const nameW = right - counterW - 12 - (left + 50);
  text(fit(bold, input.tradeName, 14, nameW), left + 50, MARGIN + 35, 14, bold);
  text(fit(regular, input.programName, 9, nameW), left + 50, MARGIN + 50, 9, regular);

  // Franja con foto o color secundario
  const bannerTop = MARGIN + HEADER_H;
  const banner = { x: MARGIN, y: y(bannerTop + BANNER_H), width: CARD_W, height: BANNER_H };
  page.drawRectangle({ ...banner, color: color(input.secondaryColor) });
  if (cover) page.drawImage(cover, banner);
  page.drawRectangle({ ...banner, color: black, opacity: 0.45 });
  const headline = fit(bold, view.headline.toUpperCase(), 7.5, CARD_W - PAD * 2 - 16);
  box(left, bannerTop + 12, bold.widthOfTextAtSize(headline, 7.5) + 16, 18, 9, black, 0.55);
  text(headline, left + 8, bannerTop + 24, 7.5, bold, white);

  if (view.stamps) {
    const { done, total } = view.stamps;
    const perRow = total > 5 ? 5 : total;
    const lines = Math.ceil(total / perRow);
    const radius = Math.min(18, (BANNER_H - 38) / (lines * 2.3));
    const step = (right - left) / Math.max(perRow, 5);
    const stampColor = color(readableOn(input.primaryColor) === "#ffffff" ? input.primaryColor : "#1a1a1b");
    for (let i = 0; i < total; i++) {
      const cx = left + step * (i % perRow) + step / 2;
      const cy = y(bannerTop + 38 + radius + Math.floor(i / perRow) * radius * 2.2);
      const isDone = i < done;
      page.drawCircle({
        x: cx, y: cy, size: radius,
        color: isDone ? white : black, opacity: isDone ? 1 : 0.35,
        borderColor: white, borderWidth: 1.5, borderDashArray: isDone || i === total - 1 ? undefined : [3, 3],
      });
      const line = (x1: number, y1: number, x2: number, y2: number, stroke = white) =>
        page.drawLine({ start: { x: cx + x1 * radius, y: cy + y1 * radius }, end: { x: cx + x2 * radius, y: cy + y2 * radius }, thickness: radius * 0.13, color: stroke });
      if (isDone) {
        line(-0.45, 0, -0.12, -0.33, stampColor);
        line(-0.12, -0.33, 0.47, 0.32, stampColor);
      } else if (i === total - 1) {
        // Regalo: caja, tapa y cinta.
        line(-0.4, 0.12, 0.4, 0.12);
        line(-0.33, 0.12, -0.33, -0.42);
        line(0.33, 0.12, 0.33, -0.42);
        line(-0.33, -0.42, 0.33, -0.42);
        line(0, 0.12, 0, -0.42);
        line(0, 0.15, -0.22, 0.42);
        line(0, 0.15, 0.22, 0.42);
      }
    }
  } else if (view.progress !== null) {
    const width = right - left;
    box(left, bannerTop + 54, width, 10, 5, white, 0.35);
    const filled = (Math.min(100, view.progress) / 100) * width;
    if (filled >= 10) box(left, bannerTop + 54, filled, 10, 5);
  }

  // Datos en dos columnas
  const colW = (right - left - 12) / 2;
  const fieldsTop = bannerTop + BANNER_H + 14;
  view.fields.forEach((field, i) => {
    const top = fieldsTop + Math.floor(i / 2) * ROW_H;
    const label = fit(bold, field.label.toUpperCase(), 7, colW);
    const value = fit(bold, field.value, 11, colW);
    if (i % 2 === 0) {
      text(label, left, top + 7, 7, bold);
      text(value, left, top + 22, 11, bold);
    } else {
      textRight(label, right, top + 7, 7, bold);
      textRight(value, right, top + 22, 11, bold);
    }
  });

  // Código QR vectorial: se lee nítido a cualquier tamaño.
  const qrTop = fieldsTop + rows * ROW_H + 12;
  const qrLeft = (PAGE_W - QR_BOX) / 2;
  box(qrLeft, qrTop, QR_BOX, QR_BOX, 14);
  const { modules } = QRCode.create(input.qrText, { errorCorrectionLevel: "M" });
  const side = QR_BOX - 28;
  const cell = side / modules.size;
  for (let row = 0; row < modules.size; row++) {
    for (let col = 0; col < modules.size; col++) {
      if (!modules.get(row, col)) continue;
      page.drawRectangle({ x: qrLeft + 14 + col * cell, y: y(qrTop + 10 + (row + 1) * cell), width: cell, height: cell, color: black });
    }
  }
  const caption = fit(regular, `${input.tradeName.toUpperCase()} ${view.memberNumber}`, 7, side);
  text(caption, (PAGE_W - regular.widthOfTextAtSize(caption, 7)) / 2, qrTop + QR_BOX - 7, 7, regular, black);

  const note = fit(regular, `Datos al ${input.issuedOn}. Muestre el código en caja.`, 8, CARD_W);
  text(note, (PAGE_W - regular.widthOfTextAtSize(note, 8)) / 2, MARGIN + cardH + 20, 8, regular, color("#66666b"));

  return pdf.save();
}
