/** Sincroniza el catálogo de roles/permisos y los consulta en tiempo de ejecución. */
import type { RoleCode } from "@/generated/prisma/enums";
import type { PrismaClient } from "@/generated/prisma/client";
import { db } from "@/lib/prisma";
import { PERMISSIONS, ROLE_DEFINITIONS } from "@/lib/permissions";

export async function syncRolesAndPermissions(client: PrismaClient) {
  await client.permission.createMany({
    data: Object.entries(PERMISSIONS).map(([code, description]) => ({ code, description })),
    skipDuplicates: true,
  });
  await client.role.createMany({
    data: Object.entries(ROLE_DEFINITIONS).map(([code, role]) => ({ code: code as RoleCode, name: role.name })),
    skipDuplicates: true,
  });
  const roles = await client.role.findMany();
  const permissions = await client.permission.findMany();
  const links = roles.flatMap((role) =>
    ROLE_DEFINITIONS[role.code].permissions.map((code) => ({
      roleId: role.id,
      permissionId: permissions.find((p) => p.code === code)!.id,
    })),
  );
  await client.$transaction([
    client.rolePermission.deleteMany(),
    client.rolePermission.createMany({ data: links }),
  ]);
}

const cache = new Map<RoleCode, { at: number; permissions: Set<string> }>();
const TTL_MS = 60_000;

export async function getRolePermissions(code: RoleCode): Promise<Set<string>> {
  const hit = cache.get(code);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.permissions;
  const rows = await db.rolePermission.findMany({ where: { role: { code } }, include: { permission: true } });
  const permissions = new Set(rows.map((r) => r.permission.code));
  cache.set(code, { at: Date.now(), permissions });
  return permissions;
}
