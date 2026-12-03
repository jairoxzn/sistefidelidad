// En Windows, una ruta con "c:" en minúscula hace que Vitest cargue dos copias
// de sí mismo ("failed to find the runner"). Se normaliza antes de lanzarlo.
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { join } from "node:path";

const cwd = realpathSync.native(process.cwd());
const result = spawnSync(process.execPath, [join(cwd, "node_modules/vitest/vitest.mjs"), "run", ...process.argv.slice(2)], {
  cwd,
  stdio: "inherit",
});
process.exit(result.status ?? 1);
