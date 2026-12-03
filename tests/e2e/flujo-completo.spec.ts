import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { chromium, expect, test, type Page } from "@playwright/test";
import QRCode from "qrcode";
import { createSuperadmin, login, PASSWORD, query } from "./helpers";

const id = randomUUID().slice(0, 8);
const business = `E2E Barber ${id}`;
const slug = `e2e-barber-${id}`;
const owner = `owner-${id}@e2e.local`;
const operator = `cajero-${id}@e2e.local`;
const superadmin = `super-${id}@e2e.local`;
const phone = `9${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;

/** Video Y4M con el QR, para alimentar la cámara falsa de Chromium. */
function writeQrVideo(path: string, text: string) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  const size = 480;
  // El lector analiza el cuadrado central (2/3 del cuadro): el QR debe caber dentro.
  const scale = Math.floor(size / 2 / modules.size);
  const offset = Math.floor((size - modules.size * scale) / 2);
  const luma = Buffer.alloc(size * size, 235);
  for (let row = 0; row < modules.size; row++) {
    for (let col = 0; col < modules.size; col++) {
      if (!modules.get(row, col)) continue;
      for (let y = 0; y < scale; y++) {
        const start = (offset + row * scale + y) * size + offset + col * scale;
        luma.fill(16, start, start + scale);
      }
    }
  }
  const chroma = Buffer.alloc((size / 2) * (size / 2) * 2, 128);
  const frame = Buffer.concat([Buffer.from("FRAME\n"), luma, chroma]);
  writeFileSync(path, Buffer.concat([Buffer.from(`YUV4MPEG2 W${size} H${size} F10:1 Ip A1:1 C420\n`), ...Array(10).fill(frame)]));
}

test.beforeAll(() => createSuperadmin(superadmin));

test("flujo completo: registro, caja, QR, canje, portal, permisos y superadmin", async ({ page, browser, baseURL }, info) => {
  const shot = (target: Page, name: string) => target.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true });

  await test.step("landing con planes desde la base", async () => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("S/ 39.00")).toBeVisible();
    await shot(page, "01-landing");
  });

  await test.step("rutas protegidas redirigen al login", async () => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });

  await test.step("registrar negocio", async () => {
    await page.goto("/register");
    await page.getByLabel("Nombre comercial").fill(business);
    await page.getByLabel("Rubro").selectOption("Barbería");
    await page.getByLabel("Su nombre").fill("Dueño E2E");
    await page.getByLabel("Correo").fill(owner);
    await page.getByLabel("Contraseña").fill(PASSWORD);
    await page.getByLabel(/Acepto los términos/).check();
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 60_000 });
    await expect(page.getByText("Período de prueba")).toBeVisible();
  });

  await test.step("crear recompensa y cliente", async () => {
    await page.goto("/dashboard/rewards");
    await page.getByRole("button", { name: "Nueva recompensa" }).click();
    const reward = page.getByRole("dialog");
    await reward.getByLabel("Nombre").fill("Perfilado gratis");
    await reward.getByLabel("Costo en puntos").fill("5");
    await reward.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByRole("cell", { name: /Perfilado gratis/ })).toBeVisible();

    await page.goto("/dashboard/customers");
    await page.getByRole("button", { name: "Nuevo cliente" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nombres").fill("Rosa");
    await dialog.getByLabel("Apellidos").fill("Quispe");
    await dialog.getByLabel("Teléfono").fill(phone);
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByRole("link", { name: "Rosa Quispe" })).toBeVisible();
  });

  await test.step("caja: buscar por teléfono y registrar compra", async () => {
    await page.goto("/dashboard/operate");
    await page.getByLabel("Buscar por teléfono o nombre").fill(phone);
    await page.getByRole("button", { name: new RegExp(phone) }).click();
    await page.getByLabel("Monto de la compra (S/)").fill("100");
    await page.getByRole("button", { name: "Registrar compra" }).click();
    await expect(page.getByTestId("balance")).toHaveText("10");
    await shot(page, "02-caja");
  });

  const [card] = await query<{ token: string }>(
    "SELECT c.token FROM customer_cards c JOIN customers u ON u.id = c.customer_id WHERE u.phone = $1 AND c.status = 'ACTIVE'",
    [phone],
  );

  await test.step("escanear el QR con la cámara", async () => {
    const video = info.outputPath("qr.y4m");
    writeQrVideo(video, `LH1:${card.token}`);
    const camera = await chromium.launch({
      args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`],
    });
    const context = await camera.newContext({ baseURL, permissions: ["camera"], storageState: await page.context().storageState() });
    const scanner = await context.newPage();
    await scanner.goto("/dashboard/operate");
    await scanner.getByRole("button", { name: "Escanear QR" }).click();
    const errors: string[] = [];
    scanner.on("console", (message) => message.type() === "error" && errors.push(message.text()));
    await expect(scanner.getByRole("link", { name: "Rosa Quispe" }))
      .toBeVisible({ timeout: 60_000 })
      .catch(async (error) => {
        await shot(scanner, "error-lector");
        console.log(errors);
        throw error;
      });
    await camera.close();
  });

  await test.step("canjear y confirmar la entrega", async () => {
    await page.getByRole("tab", { name: /Canjes/ }).click();
    await page.getByRole("button", { name: "Canjear" }).click();
    await expect(page.getByTestId("balance")).toHaveText("5");
    await page.getByRole("button", { name: "Confirmar entrega" }).click();
    await expect(page.getByRole("status")).toContainText("Entrega confirmada");
    await page.goto("/dashboard/redemptions?status=CONFIRMED");
    await expect(page.getByRole("cell", { name: /Perfilado gratis/ })).toBeVisible();
  });

  await test.step("revertir una compra sin saldo suficiente es rechazado", async () => {
    await page.goto("/dashboard/movements");
    await page.getByRole("row", { name: /Compra/ }).getByRole("button", { name: "Revertir" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Motivo").fill("Prueba de reversión");
    await dialog.getByRole("button", { name: "Revertir" }).click();
    await expect(dialog.getByRole("alert")).toContainText("saldo negativo");
    await page.keyboard.press("Escape");
  });

  await test.step("reportes y exportaciones", async () => {
    await page.goto("/dashboard/reports");
    await expect(page.getByText("Actividad por sucursal")).toBeVisible();
    await shot(page, "03-reportes");
    for (const url of ["/api/exports/customers", "/api/exports/report?format=xlsx", "/api/exports/report?format=pdf"]) {
      const response = await page.request.get(url);
      expect(response.status(), url).toBe(200);
      expect((await response.body()).subarray(0, 2).toString(), url).toBe(url.endsWith("pdf") ? "%P" : "PK");
    }
    await page.goto("/dashboard");
    await shot(page, "04-dashboard");
  });

  let activationCode = "";
  await test.step("código de activación", async () => {
    await page.goto("/dashboard/customers");
    await page.getByRole("link", { name: "Rosa Quispe" }).click();
    await shot(page, "05-cliente");
    await page.getByRole("button", { name: "Código de activación del portal" }).click();
    activationCode = (await page.getByRole("alertdialog").locator("p.font-mono").textContent())!.trim();
    await page.getByRole("button", { name: "Listo" }).click();
  });

  await test.step("portal del cliente en móvil", async () => {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    const portal = await context.newPage();
    await portal.goto(`/portal/${slug}/register`);
    await portal.getByLabel("Nombres").fill("Rosa");
    await portal.getByLabel("Apellidos").fill("Quispe");
    await portal.getByLabel("Teléfono").fill(phone);
    await portal.getByLabel("Contraseña").fill(PASSWORD);
    await portal.getByLabel(/Acepto que/).check();
    // Sin código no se puede tomar la cuenta de un teléfono ya registrado.
    await portal.getByRole("button", { name: "Crear mi acceso" }).click();
    await expect(portal.locator("form").getByRole("alert")).toContainText("código de activación");
    await portal.getByLabel(/Código de activación/).fill(activationCode);
    await portal.getByRole("button", { name: "Crear mi acceso" }).click();
    await expect(portal.getByTestId("loyalty-card")).toContainText("5", { timeout: 60_000 });
    await shot(portal, "06-portal");

    await portal.getByRole("link", { name: "Tarjeta" }).click();
    const [download] = await Promise.all([
      portal.waitForEvent("download"),
      portal.getByRole("link", { name: "Descargar PDF" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe(`tarjeta-${slug}-0001.pdf`);
    expect(readFileSync(await download.path()).subarray(0, 5).toString()).toBe("%PDF-");
    // Sin sesión no se entrega la tarjeta de nadie.
    const anonymous = await (await browser.newContext({ baseURL })).request.get(`/portal/${slug}/card/pdf`, { maxRedirects: 0 });
    expect(anonymous.status()).toBe(303);

    await portal.getByRole("link", { name: "Premios" }).click();
    await portal.getByRole("button", { name: "Canjear" }).click();
    await portal.getByRole("button", { name: "Confirmar" }).click();
    await expect(portal.getByRole("alertdialog")).toContainText("Código para Perfilado gratis");
    await portal.getByRole("button", { name: "Listo" }).click();
    await expect(portal.getByText("Tiene 0 puntos.")).toBeVisible();

    await portal.getByRole("link", { name: "Historial" }).click();
    await expect(portal.getByText("Compra de S/ 100.00")).toBeVisible();

    // La sesión de cliente no abre el panel del negocio.
    await portal.goto("/dashboard");
    await expect(portal).toHaveURL(/\/login/);
    await context.close();
  });

  await test.step("el operador no accede a configuración", async () => {
    await page.goto("/dashboard/staff");
    await page.getByRole("button", { name: "Nuevo empleado" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nombre").fill("Cajero E2E");
    await dialog.getByLabel("Correo (usuario)").fill(operator);
    await dialog.getByLabel("Contraseña inicial").fill(PASSWORD);
    await dialog.getByLabel("Sucursal principal").check();
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByRole("cell", { name: new RegExp(operator) })).toBeVisible();

    const context = await browser.newContext({ baseURL });
    const cashier = await context.newPage();
    await login(cashier, operator);
    await expect(cashier).toHaveURL(/\/dashboard$/, { timeout: 60_000 });
    await expect(cashier.getByRole("link", { name: "Empresa y marca" })).toHaveCount(0);
    await cashier.goto("/dashboard/settings");
    await expect(cashier).toHaveURL(/denied=1/);
    await cashier.goto("/superadmin");
    await expect(cashier).toHaveURL(/\/dashboard/);
    expect((await cashier.request.get("/api/exports/customers", { maxRedirects: 0 })).status()).not.toBe(200);
    await context.close();
  });

  await test.step("superadmin suspende la empresa", async () => {
    const context = await browser.newContext({ baseURL });
    const admin = await context.newPage();
    await login(admin, superadmin);
    await expect(admin).toHaveURL(/\/superadmin$/, { timeout: 60_000 });
    await shot(admin, "07-superadmin");
    await admin.goto(`/superadmin/tenants?q=${encodeURIComponent(business)}`);
    await admin.getByRole("link", { name: business, exact: true }).click();
    await admin.getByRole("button", { name: "Suspender" }).click();
    await admin.getByRole("button", { name: "Confirmar" }).click();
    await expect(admin.getByRole("button", { name: "Reactivar" })).toBeVisible();
    await context.close();

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/account-blocked\?reason=suspended/);
    expect((await page.goto(`/portal/${slug}`))?.status()).toBe(404);
  });
});
