# LoyaltyHub

Plataforma SaaS multi-tenant de fidelización de clientes (puntos, visitas, niveles, recompensas, tarjeta digital con QR) para cualquier tipo de negocio.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · shadcn/ui · Lucide · React Hook Form · Zod · Recharts · Vercel Blob · Prisma 7 · PostgreSQL (Neon) · Auth.js v5 (beta) · Argon2id.

## Instalación local

Requisitos: Node.js 22 (probado con 22.16; `package.json` fija `22.x` para Vercel) y una base PostgreSQL 15+ (Neon).

```bash
npm install
cp .env.example .env     # complete DATABASE_URL, DIRECT_URL, AUTH_SECRET, AUTH_URL, APP_URL
npm run db:deploy        # aplica las migraciones
npm run db:seed          # roles, permisos, planes y (fuera de producción) datos demo
npm run dev              # http://localhost:3000
```

`DATABASE_URL` es la conexión con pool (la usa la aplicación). `DIRECT_URL` es la directa, sin pgbouncer (migraciones, seed y pruebas). En Neon corresponden a `DATABASE_URL` y `DATABASE_URL_UNPOOLED`.

### Credenciales demo

Solo funcionan en desarrollo: en producción el inicio de sesión rechaza las cuentas demo y el seed no las crea. Contraseña de todas: `                                                                                          `

| Rol | Correo |
|---|---|
| Superadministrador | `superadmin@loyaltyhub.demo` |
| Administrador | `admin@barberclub.demo` · `admin@cafecentral.demo` · `admin@modafashion.demo` |
| Gerente | `gerente@barberclub.demo` (mismo patrón en los otros) |
| Operador / cajero | `cajero@barberclub.demo` (mismo patrón en los otros) |

Portal de clientes (teléfono + contraseña):

| Negocio | Enlace | Teléfono |
|---|---|---|
| Barber Club | `/portal/barber-club` | `911000001` |
| Café Central | `/portal/cafe-central` | `922000001` |
| Moda Fashion | `/portal/moda-fashion` | `933000001` |

> El personal y los clientes usan la misma cookie de sesión. Para probar el panel y el portal a la vez, abra el portal en una ventana privada.

## Cómo probarlo a mano

1. Entre como `admin@barberclub.demo` → **Caja** → busque `911000001` → registre una compra de S/ 100 (+10 puntos; con la campaña demo de puntos dobles, +20).
2. En la pestaña **Canjes** de la caja, canjee un premio y confirme la entrega.
3. En **Movimientos**, revierta una compra: se crea un movimiento compensatorio.
4. En **Clientes** → ficha → **Código de activación del portal**; úselo en `/portal/barber-club/register` con el teléfono del cliente.
5. Entre como superadministrador: empresas, planes, pagos, suspensión.
6. El lector QR necesita cámara y `localhost` o HTTPS.

## Comandos

| Comando | Para qué |
|---|---|
| `npm run dev` / `build` / `start` | Desarrollo, compilación, producción |
| `npm run typecheck` / `lint` | TypeScript y ESLint |
| `npm run db:deploy` / `db:status` / `db:migrate` | Migraciones |
| `npm run db:seed` | Datos de referencia y demo |
| `npm run db:test:prepare` | Crea y migra la base `<nombre>_test` |
| `npm test` | Pruebas unitarias y de integración |
| `npx playwright install chromium` y `npm run test:e2e` | Prueba de extremo a extremo |
| `npm run superadmin:create -- correo "Nombre"` | Superadministrador real |

## Arquitectura

```text
src/
├── app/          Rutas: (marketing), (auth), superadmin, dashboard, portal, api
├── components/   ui (shadcn), shared, layout, dashboard, loyalty, customers, rewards
├── modules/      Un dominio por carpeta: service.ts (lógica) y actions.ts (Server Actions)
├── services/     loyalty-engine, ledger, loyalty-math, redemption, qr, notification, guards
├── lib/          prisma, auth, tenant-context, permissions, validations, utils
└── types/
prisma/           schema.prisma, migrations, seed
tests/            unit, integration, e2e
```

La lógica de negocio no depende de React: recibe un `TenantContext` y se prueba directamente.

**Diseño:** estilo inspirado en las guías de Apple. Colores, radios y sombras se definen en `app/globals.css`; la tipografía es la del sistema en equipos Apple e Inter en el resto. Solo hay tema claro.

### Aislamiento multi-tenant

1. **Sesión:** el tenant y el rol salen de la membresía en base de datos (`lib/tenant-context.ts`). Nunca se acepta un `tenant_id` del navegador.
2. **Claves foráneas compuestas** `(tenant_id, id)`: una fila no puede referenciar datos de otra empresa.
3. **Row-Level Security:** cada operación de negocio corre en `withTenant()`, que cambia al rol `loyaltyhub_app` (sin `BYPASSRLS`) y fija `app.tenant_id` dentro de la transacción. Es necesario porque el propietario de la base en Neon sí tiene `BYPASSRLS`.

La conexión propietaria (`db`, `withSystem`) se reserva para autenticación, superadministración, alta de negocios, gestión de empleados (tabla global `users`) y resolución del enlace del portal. Al modificar ese código, filtre siempre por `tenantId`.

Si `DATABASE_URL` usa un usuario distinto del que ejecutó las migraciones, concédale el rol: `GRANT loyaltyhub_app TO <usuario>;`.

Al agregar una tabla de negocio, su migración debe habilitar RLS, crear la política y otorgar permisos (vea `prisma/migrations/20261203000100_security`).

### Motor y ledger

- **Número de socio:** correlativo por empresa; lo asigna un trigger al crear el cliente (`customers.member_number`).
- **Tarjeta en PDF:** `/portal/<negocio>/card/pdf` entrega la del cliente con sesión. Solo incluye logotipo y portada subidos a Vercel Blob (no se descargan enlaces ajenos desde el servidor).
- **Tarjeta digital:** `modules/portal/card.ts` decide qué mostrar según el programa (sellos o puntos); la foto de fondo es la imagen de portada de la empresa.
- Los puntos se calculan solo en el servidor con la regla vigente. Cambiar reglas publica una versión nueva.
- `loyalty_ledger` y `audit_logs` son inmutables (triggers). Los errores se corrigen con reversiones.
- Cada operación bloquea la cuenta (`FOR UPDATE`) y lleva clave de idempotencia.
- `point_lots` permite consumir puntos FIFO por vencimiento. Invariante: saldo = suma del ledger = suma restante de lotes.
- La base impide saldos y stock negativos con restricciones `CHECK`.

### Roles

| Rol | Alcance |
|---|---|
| Superadministrador | Toda la plataforma |
| Administrador del negocio | Toda su empresa |
| Gerente | Sus sucursales: operación, ajustes, reversiones, reportes, exportación |
| Operador | Sus sucursales: clientes, compras, visitas, canjes |
| Cliente | Solo su perfil en el portal del negocio |

El catálogo está en `lib/permissions.ts` y se sincroniza a `roles`, `permissions` y `role_permissions` con el seed.

## Integraciones opcionales

**Correo (SMTP).** Complete `EMAIL_SERVER_*` y `EMAIL_FROM`. Con correo configurado, el inicio de sesión exige correo verificado. Sin él, los enlaces de verificación y recuperación se imprimen en la consola del servidor **solo en desarrollo**; en producción no se envían.

**Imágenes (Vercel Blob).** Requiere `BLOB_READ_WRITE_TOKEN`, de un almacén **público** (producción usa `loyaltyhub-imagenes`). En local se obtiene con `npx vercel@latest env pull`, que lo escribe en `.env.local`. Sin configurar, se admiten URLs `https`. Reemplazar una imagen no borra la anterior del almacén.

Toda imagen subida (PNG, JPG o WebP, hasta 2 MB) se convierte a WebP en el servidor, se reduce a 1600 px de lado mayor, se orienta según la cámara y pierde sus metadatos. Los enlaces `https` pegados a mano no se convierten.

**Tarea programada.** `GET /api/cron/maintenance` con `Authorization: Bearer $CRON_SECRET` vence canjes, puntos y suscripciones, envía correos en cola y limpia datos temporales. `vercel.json` la programa a diario. Los puntos vencidos tampoco se pueden gastar aunque el cron no haya corrido.

## Despliegue en Vercel + Neon

**Producción actual:** https://loyaltyhub-five.vercel.app (proyecto `loyaltyhub`, base `neondb_prod`, sin datos demo).

- Publicar cambios: `npx vercel@latest deploy --prod` (Vercel no está conectado a GitHub: hacer `git push` no despliega).
- Cambios de esquema: antes de publicar, ejecute `npm run db:deploy` con `DIRECT_URL` apuntando a `neondb_prod`.
- Superadministrador de producción: `npm run superadmin:create:prod -- correo "Nombre"`.
- Si cambia la contraseña de la base, actualice `DATABASE_URL` y `DIRECT_URL` en Vercel y vuelva a publicar.

Para montar un entorno nuevo desde cero:

1. Cree una base de producción **distinta** de la de desarrollo.
2. En Vercel defina las variables de `.env.example` (`AUTH_URL` y `APP_URL` con su dominio; `AUTH_SECRET` y `CRON_SECRET` nuevos).
3. Desde su equipo, con `DIRECT_URL` de producción: `npm run db:deploy`.
4. Cargue roles y planes y cree el superadministrador: `npm run superadmin:create -- correo "Nombre"` (apuntando `DATABASE_URL` a producción).
5. Despliegue. La compilación necesita acceso a la base (la landing lee los planes).

**Copias de seguridad.** Active en Neon la restauración a un punto en el tiempo con la retención que su plan permita, programe además un `pg_dump` periódico con `DIRECT_URL` y ensaye la restauración. La aplicación no hace copias por sí misma.

## Datos personales (Ley N.° 29733, Perú)

Implementado: datos mínimos (DNI y nacimiento opcionales), consentimiento por canal con historial, revocación desde el portal, QR sin datos personales, contraseñas con Argon2id, auditoría y aislamiento por empresa.

Falta antes de operar comercialmente: revisión legal de la política de privacidad, términos del servicio, inscripción del banco de datos que corresponda, y un procedimiento (hoy manual) para atender derechos ARCO, incluida la anonimización.

## Supuestos adoptados

- Un programa activo por empresa; el tipo híbrido cubre puntos y visitas.
- Conversión por unidades completas: S/ 99 con "S/ 10 = 1 punto" da 9.
- Los multiplicadores de campaña no se acumulan (se usa el mayor); los bonos fijos sí. Las campañas aplican a compras, no a visitas.
- El canje descuenta puntos al solicitarse; cancelar o vencer los devuelve. Un canje entregado no se cancela.
- Precio anual de referencia = 10 meses. Los planes se editan desde el panel.
- El período de prueba es de 14 días; el cambio de plan por cuenta propia solo durante la prueba.
- Cada correo de personal pertenece a una sola empresa.
- Zona horaria America/Lima y moneda PEN.

## Estado

Terminado y ejercitado por pruebas unitarias, de integración o de extremo a extremo: registro y acceso, multi-tenancy, roles, superadministrador, empresas, planes, sucursales, empleados, clientes, motor de puntos y visitas, niveles, campañas, ledger, vencimientos, reversiones, QR, recompensas, canjes, portal, reportes y exportaciones.

Implementado pero **sin probar contra un proveedor real** (faltan credenciales): envío SMTP y la ejecución programada del cron en Vercel.

El despliegue en Vercel se comprobó con peticiones a las páginas públicas, la protección de rutas privadas y `/api/health`; no se han ejecutado las pruebas de extremo a extremo contra producción.

Cobertura parcial: la recuperación de contraseña y la verificación de correo se prueban a nivel de servicio, no sus pantallas; de las exportaciones se comprueba que se generan, no su contenido; la edición del perfil desde el portal y el botón de revocar tarjeta no tienen prueba de interfaz.

Pendiente o fuera del MVP:

- Pasarela de pagos (hoy los pagos se registran y aprueban a mano).
- Envío por WhatsApp (se encola, no se envía).
- Verificación del teléfono por SMS en el autorregistro del portal: alguien podría registrar un teléfono ajeno que aún no sea cliente; el local lo corrige emitiendo un código de activación.
- Cashback y misiones.
- Segmentación de campañas por nivel.
- Cabecera Content-Security-Policy.
- Listado y cierre manual de sesiones activas (se invalidan al cambiar contraseña, rol o estado).

## Notas técnicas

- `pg` muestra una advertencia de obsolescencia (`client.query() when the client is already executing a query`) originada en consultas relacionadas de Prisma dentro de transacciones. No afecta hoy; revisar antes de pasar a `pg` 9.
- Prisma se mantiene en 7.10.x: la etiqueta `latest` publicaba una versión candidata de la 8.
- Con la base lejos del servidor, cada operación suma varios viajes de red. En producción use la misma región para Vercel y Neon.
- El límite de intentos usa la IP de `x-forwarded-for`, fiable detrás de Vercel o un proxy propio.
- En Windows, Vitest falla si la ruta empieza con `c:` en minúscula; `npm test` ya la normaliza.
