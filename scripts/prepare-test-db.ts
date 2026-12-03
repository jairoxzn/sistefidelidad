import "dotenv/config";
import { execSync } from "node:child_process";
import { Client } from "pg";
import { toTestUrl } from "./test-url";

async function main() {
  const testUrl = toTestUrl(process.env.DIRECT_URL);
  const name = new URL(testUrl).pathname.slice(1);
  const client = new Client({ connectionString: process.env.DIRECT_URL });
  await client.connect();
  const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
  if (exists.rowCount === 0) {
    await client.query(`CREATE DATABASE "${name.replace(/"/g, "")}"`);
    console.log(`Base de pruebas "${name}" creada`);
  }
  await client.end();
  execSync("npx prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DIRECT_URL: testUrl } });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
