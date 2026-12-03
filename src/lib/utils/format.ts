export const TIME_ZONE = "America/Lima";
// Perú no aplica horario de verano: UTC-5 todo el año.
const LIMA_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

type Numeric = number | string | { toString(): string };

export const toNumber = (value: Numeric | null | undefined) => (value == null ? 0 : Number(value.toString()));

export const formatMoney = (value: Numeric | null | undefined) =>
  `S/ ${toNumber(value).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const formatNumber = (value: Numeric | null | undefined) =>
  toNumber(value).toLocaleString("es-PE", { maximumFractionDigits: 2 });

/** Número de socio como se imprime en la tarjeta: 42 → "0042". */
export const formatMemberNumber = (value: number) => String(value).padStart(4, "0");

export const formatDate = (value: Date | string | null | undefined) =>
  value ? new Date(value).toLocaleDateString("es-PE", { timeZone: TIME_ZONE, day: "2-digit", month: "short", year: "numeric" }) : "—";

export const formatDateTime = (value: Date | string | null | undefined) =>
  value
    ? new Date(value).toLocaleString("es-PE", { timeZone: TIME_ZONE, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "—";

/** Fecha calendario (columnas DATE), sin conversión de zona horaria. */
export const formatDay = (value: Date | null | undefined) =>
  value ? value.toLocaleDateString("es-PE", { timeZone: "UTC", day: "2-digit", month: "short", year: "numeric" }) : "—";

export const limaDateKey = (date: Date) => new Date(date.getTime() - LIMA_OFFSET_MS).toISOString().slice(0, 10);

export const startOfLimaDay = (date: Date) => new Date(Date.parse(`${limaDateKey(date)}T00:00:00.000Z`) + LIMA_OFFSET_MS);

/** Convierte "YYYY-MM-DD" (hora de Lima) en el instante de inicio o fin del día. */
export const parseLimaDate = (value: string, endOfDay = false) =>
  new Date(Date.parse(`${value}T00:00:00.000Z`) + LIMA_OFFSET_MS + (endOfDay ? DAY_MS - 1 : 0));

export const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);

export function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

export const normalizePhone = (value: string) => {
  const digits = value.replace(/\D/g, "");
  return digits.length === 11 && digits.startsWith("51") ? digits.slice(2) : digits;
};

export const slugify = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
