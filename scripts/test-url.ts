/** Las pruebas usan una base separada: <nombre>_test en el mismo servidor. */
export function toTestUrl(url: string | undefined): string {
  if (!url) throw new Error("Faltan DATABASE_URL / DIRECT_URL en .env");
  const parsed = new URL(url);
  if (!parsed.pathname.endsWith("_test")) parsed.pathname = `${parsed.pathname}_test`;
  return parsed.toString();
}
