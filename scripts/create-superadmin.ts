/** Crea un superadministrador real. Uso: npm run superadmin:create -- correo@dominio.com "Nombre" */
import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { db } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/utils/crypto";
import { password as passwordSchema, email as emailSchema } from "../src/lib/validations/common";
import { seedBase } from "../prisma/seed-base";

async function main() {
  const [rawEmail, name] = process.argv.slice(2);
  if (!rawEmail || !name) throw new Error('Uso: npm run superadmin:create -- correo@dominio.com "Nombre"');
  const email = emailSchema.parse(rawEmail);
  // Se pide por consola para que la contraseña no quede en el historial del shell.
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const password = passwordSchema.parse(await prompt.question("Contraseña (mín. 8, letras y números): "));
  prompt.close();

  await seedBase(db);
  if (await db.user.findUnique({ where: { email } })) throw new Error("Ya existe una cuenta con ese correo");
  await db.user.create({
    data: { email, name, passwordHash: await hashPassword(password), isSuperAdmin: true, emailVerifiedAt: new Date() },
  });
  console.log(`Superadministrador ${email} creado`);
}

main()
  .then(() => db.$disconnect())
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
