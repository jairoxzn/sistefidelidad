/**
 * Igual que create-superadmin, pero contra la base de producción (`neondb_prod`,
 * en el mismo servidor del `.env`). Uso: npm run superadmin:create:prod -- correo "Nombre"
 */
import "dotenv/config";

const url = new URL(process.env.DATABASE_URL ?? "");
url.pathname = "/neondb_prod";
process.env.DATABASE_URL = url.toString();
console.log("Base de datos: neondb_prod (producción)");

// Importación diferida: el cliente de Prisma debe leer la URL ya cambiada.
void import("./create-superadmin");
