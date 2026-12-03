import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createSuperadmin, login, query, registerBusiness, submitDialog, toast } from "./helpers";

const id = randomUUID().slice(0, 8);
const business = `E2E Admin ${id}`;
const slug = `e2e-admin-${id}`;
const owner = `admin-${id}@e2e.local`;
const superadmin = `super2-${id}@e2e.local`;
const phone = `9${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;

test.beforeAll(() => createSuperadmin(superadmin));

test("administración: marca, programa, campañas, sucursales, pagos y superadmin", async ({ page, browser, baseURL, request }) => {
  await registerBusiness(page, business, owner);

  await test.step("marca y datos de la empresa", async () => {
    await page.goto("/dashboard/settings");
    // El valor actual aparece al hidratar: escribir antes se perdería.
    await expect(page.getByLabel("Color principal")).toHaveValue("#1c4e80");
    await page.getByLabel("Color principal").fill("#7c2d5c");
    await page.getByLabel("Nombre de los puntos").fill("estrellas");
    await page.getByLabel("Mensaje de bienvenida").fill("Bienvenido al club");
    await page.locator("form").filter({ hasText: "Color principal" }).getByRole("button", { name: "Guardar" }).click();
    await toast(page, "Identidad visual actualizada");
    await page.getByLabel("RUC").fill("20123456789");
    await page.getByLabel("Instagram").fill("@club");
    await page.locator("form").filter({ hasText: "Razón social" }).getByRole("button", { name: "Guardar" }).click();
    await toast(page, "Datos de la empresa guardados");

    const guest = await browser.newPage({ baseURL });
    await guest.goto(`/portal/${slug}`);
    await expect(guest.getByText("Bienvenido al club")).toBeVisible();
    const primary = await guest.getByRole("button", { name: "Ver mi tarjeta" }).evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(primary).toBe("rgb(124, 45, 92)");
    await guest.close();
  });

  await test.step("programa híbrido, regla versionada y niveles", async () => {
    await page.goto("/dashboard/rewards");
    await submitDialog(page, page.getByRole("button", { name: "Nueva recompensa" }), async (d) => {
      await d.getByLabel("Nombre").fill("Premio visitas");
      await d.getByLabel(/Costo en/).fill("0");
    });
    await submitDialog(page, page.getByRole("row", { name: /Premio visitas/ }).getByRole("button", { name: "Editar" }), async (d) => {
      await d.getByLabel("Stock").fill("10");
    });
    await expect(page.getByRole("row", { name: /Premio visitas/ })).toContainText("10");

    await page.goto("/dashboard/program");
    await page.getByLabel("Tipo de programa").selectOption("HYBRID");
    await page.locator("form").filter({ hasText: "Tipo de programa" }).getByRole("button", { name: "Guardar" }).click();
    await toast(page, "Programa actualizado");
    await page.getByLabel("Visitas para el premio").fill("1");
    await page.getByLabel("Premio por visitas").selectOption({ label: "Premio visitas" });
    await page.getByRole("button", { name: "Publicar nueva versión" }).click();
    await expect(page.getByRole("heading", { name: /versión 2/ })).toBeVisible();

    await submitDialog(page, page.getByRole("button", { name: "Nuevo nivel" }), async (d) => {
      await d.getByLabel("Nombre").fill("Oro");
      await d.getByLabel(/Desde/).fill("100");
    });
    await submitDialog(page, page.getByRole("row", { name: /Oro/ }).getByRole("button", { name: "Editar" }), async (d) => {
      await d.getByLabel("Beneficios").fill("Atención preferente");
    });
    await page.getByRole("row", { name: /Oro/ }).getByRole("button", { name: "Eliminar" }).click();
    await page.getByRole("button", { name: "Confirmar" }).click();
    await expect(page.getByText("Sin niveles")).toBeVisible();
  });

  await test.step("cambio de plan, sucursales y empleados", async () => {
    await page.goto("/dashboard/subscription");
    await page.getByRole("listitem").filter({ hasText: "Pro" }).getByRole("button", { name: "Elegir" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: "Pro" })).toContainText("Plan actual");

    await page.goto("/dashboard/branches");
    await submitDialog(page, page.getByRole("button", { name: "Nueva sucursal" }), async (d) => {
      await d.getByLabel("Nombre").fill("Sede Norte");
    });
    await submitDialog(page, page.getByRole("row", { name: /Sede Norte/ }).getByRole("button", { name: "Editar" }), async (d) => {
      await d.getByLabel("Dirección").fill("Av. Norte 100");
      await d.getByLabel("Permite canjes").uncheck();
    });
    await expect(page.getByRole("row", { name: /Sede Norte/ })).toContainText("Av. Norte 100");

    await page.goto("/dashboard/staff");
    await submitDialog(page, page.getByRole("button", { name: "Nuevo empleado" }), async (d) => {
      await d.getByLabel("Nombre").fill("Gerente E2E");
      await d.getByLabel("Correo (usuario)").fill(`gerente-${id}@e2e.local`);
      await d.getByLabel("Contraseña inicial").fill("Secreta123");
      await d.getByLabel("Rol").selectOption("MANAGER");
      await d.getByLabel("Sede Norte").check();
    });
    await submitDialog(page, page.getByRole("row", { name: /Gerente E2E/ }).getByRole("button", { name: "Editar" }), async (d) => {
      await d.getByLabel("Cargo").fill("Encargado");
    });
  });

  await test.step("cliente: alta, edición y visita con premio", async () => {
    await page.goto("/dashboard/customers");
    await submitDialog(page, page.getByRole("button", { name: "Nuevo cliente" }), async (d) => {
      await d.getByLabel("Nombres").fill("Luis");
      await d.getByLabel("Apellidos").fill("Rojas");
      await d.getByLabel("Teléfono").fill(phone);
      await d.getByLabel("Correo (opcional)").fill(`luis-${id}@e2e.local`);
      await d.getByLabel("Autoriza promociones por correo").check();
    });
    await page.getByRole("link", { name: "Luis Rojas" }).click();
    await submitDialog(page, page.getByRole("button", { name: "Editar" }), async (d) => {
      await d.getByLabel("DNI (opcional)").fill("45678912");
    });
    await expect(page.getByText("45678912")).toBeVisible();
    await submitDialog(page, page.getByRole("button", { name: "Ajustar puntos" }), async (d) => {
      await d.getByLabel("Puntos (+/-)").fill("7");
      await d.getByLabel("Motivo").fill("Saldo inicial migrado");
    });

    await page.getByRole("link", { name: "Operar" }).click();
    await expect(page.getByTestId("balance")).toHaveText("7");
    await page.getByRole("tab", { name: "Visita" }).click();
    await page.getByRole("button", { name: "Registrar visita" }).click();
    await expect(page.getByRole("status")).toContainText("Premio visitas");

    await page.goto("/dashboard/redemptions");
    await page.getByRole("button", { name: "Cancelar" }).click();
    await page.getByRole("button", { name: "Confirmar" }).click();
    await expect(page.getByRole("row", { name: /Premio visitas/ })).toContainText("Cancelado");
  });

  await test.step("campaña con notificación solo a quienes consintieron", async () => {
    await page.goto("/dashboard/campaigns");
    await submitDialog(page, page.getByRole("button", { name: "Nueva campaña" }), async (d) => {
      await d.getByLabel("Nombre").fill("Dobles");
      await d.getByLabel("Fin").fill("2099-12-31");
      await d.getByLabel("Estado").selectOption("ACTIVE");
    });
    await page.getByRole("button", { name: "Notificar" }).click();
    await page.getByRole("button", { name: "Confirmar" }).click();
    await expect(page.getByRole("row", { name: /Dobles/ })).toContainText("1 en cola");
  });

  await test.step("informar pago y aprobarlo como superadmin", async () => {
    await page.goto("/dashboard/subscription");
    await submitDialog(page, page.getByRole("button", { name: "Informar pago" }), async (d) => {
      await d.getByLabel("Monto pagado (S/)").fill("79");
      await d.getByLabel("N.° de operación").fill(`OP-${id}`);
    });
    await expect(page.getByRole("row", { name: new RegExp(`OP-${id}`) })).toContainText("Pendiente");

    const context = await browser.newContext({ baseURL });
    const admin = await context.newPage();
    await login(admin, superadmin);
    await expect(admin).toHaveURL(/\/superadmin$/, { timeout: 60_000 });
    await admin.goto("/superadmin/payments?status=PENDING");
    await admin.getByRole("row", { name: new RegExp(`OP-${id}`) }).getByRole("button", { name: "Aprobar" }).click();
    await admin.getByRole("button", { name: "Confirmar" }).click();
    await expect(admin.getByRole("row", { name: new RegExp(`OP-${id}`) })).toHaveCount(0);

    await admin.goto("/superadmin/plans");
    const code = `T${id.toUpperCase()}`;
    await submitDialog(admin, admin.getByRole("button", { name: "Nuevo plan" }), async (d) => {
      await d.getByLabel("Código").fill(code);
      await d.getByLabel("Nombre").fill(`Plan ${id}`);
      await d.getByLabel("Precio mensual (S/)").fill("10");
    });
    await submitDialog(admin, admin.getByRole("row", { name: new RegExp(code) }).getByRole("button", { name: "Editar" }), async (d) => {
      await d.getByLabel("Plan disponible").uncheck();
    });
    await expect(admin.getByRole("row", { name: new RegExp(code) })).toContainText("Inactivo");

    await admin.goto("/superadmin/settings");
    await admin.getByRole("button", { name: "Guardar" }).click();
    await toast(admin, "Parámetros guardados");

    await admin.goto("/superadmin/tenants");
    await submitDialog(admin, admin.getByRole("button", { name: "Registrar empresa" }), async (d) => {
      await d.getByLabel("Nombre comercial").fill(`Alta ${id}`);
      await d.getByLabel("Nombre del administrador").fill("Nueva Persona");
      await d.getByLabel("Correo del administrador").fill(`alta-${id}@e2e.local`);
      await d.getByLabel("Contraseña inicial").fill("Secreta123");
    });
    await expect(admin.getByRole("heading", { name: `Alta ${id}` })).toBeVisible();
    await submitDialog(admin, admin.getByRole("button", { name: "Ajustar suscripción" }), async (d) => {
      await d.getByLabel("Límite de clientes").fill("5000");
    });
    await submitDialog(admin, admin.getByRole("button", { name: "Registrar pago" }), async (d) => {
      await d.getByLabel("Referencia").fill("MANUAL-1");
    });
    await expect(admin.getByText("Aprobado").first()).toBeVisible();
    await context.close();

    await page.reload();
    await expect(page.getByRole("row", { name: new RegExp(`OP-${id}`) })).toContainText("Aprobado");
    await expect(page.getByText("Período de prueba hasta")).toHaveCount(0);
  });

  await test.step("tarea de mantenimiento protegida", async () => {
    expect((await request.get("/api/cron/maintenance")).status()).toBe(401);
    const response = await request.get("/api/cron/maintenance", { headers: { authorization: "Bearer e2e-cron-secret" }, timeout: 300_000 });
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ failedTenants: 0 });
    await query("DELETE FROM rate_limits");
  });
});
