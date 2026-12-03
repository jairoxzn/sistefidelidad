import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type Sheet = { name: string; columns: string[]; rows: (string | number)[][] };

/** Evita que un texto del usuario se interprete como fórmula al abrir el archivo. */
const safeCell = (value: string | number) => (typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value);

export async function toExcel(sheets: Sheet[]): Promise<ArrayBuffer> {
  const book = new ExcelJS.Workbook();
  for (const sheet of sheets) {
    const ws = book.addWorksheet(sheet.name);
    ws.addRow(sheet.columns).font = { bold: true };
    for (const row of sheet.rows) ws.addRow(row.map(safeCell));
    ws.columns.forEach((column, i) => {
      column.width = Math.min(40, Math.max(12, ...[sheet.columns, ...sheet.rows].map((r) => String(r[i] ?? "").length + 2)));
    });
  }
  return (await book.xlsx.writeBuffer()) as ArrayBuffer;
}

/** Las fuentes estándar de PDF solo cubren Latin-1. */
const latin = (value: string | number) => String(value).replace(/[^\x20-\x7e\xa0-\xff]/g, "?");

export async function toPdf(title: string, subtitle: string, sheets: Sheet[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const [width, height, margin] = [595, 842, 40];
  let page = pdf.addPage([width, height]);
  let y = height - margin;

  const line = (cells: (string | number)[], options: { size?: number; strong?: boolean } = {}) => {
    const { size = 9, strong = false } = options;
    if (y < margin + size) {
      page = pdf.addPage([width, height]);
      y = height - margin;
    }
    const column = (width - margin * 2) / Math.max(cells.length, 1);
    cells.forEach((cell, i) => {
      const max = cells.length === 1 ? 100 : Math.floor(column / (size * 0.52));
      page.drawText(latin(cell).slice(0, max), { x: margin + column * i, y, size, font: strong ? bold : font, color: rgb(0.1, 0.1, 0.11) });
    });
    y -= size + 6;
  };

  line([title], { size: 15, strong: true });
  line([subtitle]);
  for (const sheet of sheets) {
    y -= 10;
    line([sheet.name], { size: 11, strong: true });
    line(sheet.columns, { strong: true });
    for (const row of sheet.rows) line(row);
  }
  return pdf.save();
}

export function download(body: ArrayBuffer | Uint8Array, filename: string, type: "xlsx" | "pdf") {
  return new Response(body as BodyInit, {
    headers: {
      "Content-Type": type === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}.${type}"`,
      "Cache-Control": "no-store",
    },
  });
}
