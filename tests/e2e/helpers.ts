import { expect, type Locator, type Page } from "@playwright/test";
import { hash } from "@node-rs/argon2";
import { Client } from "pg";

export const PASSWORD = "Secreta123";

export async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const client = new Client({ connectionString: process.env.DIRECT_URL });
  await client.connect();
  try {
    return (await client.query(sql, params)).rows as T[];
  } finally {
    await client.end();
  }
}

export async function createSuperadmin(email: string) {
  await query("DELETE FROM rate_limits");
  await query(
    `INSERT INTO users (id, email, name, password_hash, is_super_admin, email_verified_at, updated_at)
     VALUES (gen_random_uuid(), $1, 'Super E2E', $2, true, now(), now())`,
    [email, await hash(PASSWORD)],
  );
}

export async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

export async function registerBusiness(page: Page, business: string, email: string) {
  await page.goto("/register");
  await page.getByLabel("Nombre comercial").fill(business);
  await page.getByLabel("Rubro").selectOption("Barbería");
  await page.getByLabel("Su nombre").fill("Dueño E2E");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByLabel(/Acepto los términos/).check();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 60_000 });
}

/** Abre un diálogo, deja que se rellene y espera a que se guarde y cierre. */
export async function submitDialog(page: Page, open: Locator, fill: (dialog: Locator) => Promise<void>, button = "Guardar") {
  await open.click();
  const dialog = page.getByRole("dialog");
  await fill(dialog);
  await dialog.getByRole("button", { name: button }).click();
  await expect(dialog).toHaveCount(0);
}

export const toast = (page: Page, text: string) => expect(page.getByText(text).last()).toBeVisible();
