/**
 * Empleados. Toca la tabla global users, por lo que usa la conexión de plataforma
 * filtrando SIEMPRE por ctx.tenantId (las claves compuestas impiden cruces).
 */
import { withSystem, withTenant, type Tx } from "@/lib/prisma";
import { assertCan, type TenantContext } from "@/lib/context";
import { audit } from "@/lib/audit";
import { conflict, invalid, notFound } from "@/lib/errors";
import { hashPassword } from "@/lib/utils/crypto";
import { addDays } from "@/lib/utils/format";
import type { StaffInput } from "@/lib/validations/business";
import { assertWithinLimit } from "@/modules/subscriptions/service";
import { sendVerificationEmail } from "@/modules/auth/service";
import { emailConfigured } from "@/lib/email";

async function setBranches(tx: Tx, tenantId: string, staffId: string, input: StaffInput) {
  if (input.role !== "BUSINESS_ADMIN" && input.branchIds.length === 0) {
    throw invalid("Asigne al menos una sucursal a gerentes y operadores");
  }
  const found = await tx.branch.count({ where: { tenantId, id: { in: input.branchIds } } });
  if (found !== new Set(input.branchIds).size) throw notFound("Una de las sucursales");
  await tx.staffBranch.deleteMany({ where: { tenantId, staffId } });
  await tx.staffBranch.createMany({ data: [...new Set(input.branchIds)].map((branchId) => ({ tenantId, staffId, branchId })) });
}

export function listStaff(ctx: TenantContext) {
  assertCan(ctx, "staff.view");
  const since = addDays(new Date(), -30);
  return withTenant(ctx.tenantId, async (tx) => {
    const members = await tx.tenantMember.findMany({
      where: {
        tenantId: ctx.tenantId,
        // Un gerente solo ve a quienes comparten sus sucursales.
        ...(ctx.branchIds ? { staff: { branches: { some: { branchId: { in: ctx.branchIds } } } } } : {}),
      },
      include: {
        role: true,
        user: { select: { id: true, name: true, email: true, lastLoginAt: true } },
        staff: { include: { branches: { include: { branch: { select: { id: true, name: true } } } } } },
      },
      orderBy: { createdAt: "asc" },
    });
    const activity = await tx.loyaltyTransaction.groupBy({
      by: ["userId"],
      where: { tenantId: ctx.tenantId, createdAt: { gte: since } },
      _count: true,
    });
    return members.map((m) => ({ ...m, operations: activity.find((a) => a.userId === m.userId)?._count ?? 0 }));
  });
}

export function getStaffActivity(ctx: TenantContext, userId: string) {
  assertCan(ctx, "staff.view");
  return withTenant(ctx.tenantId, (tx) =>
    tx.auditLog.findMany({ where: { tenantId: ctx.tenantId, userId }, orderBy: { createdAt: "desc" }, take: 50 }),
  );
}

export async function createStaff(ctx: TenantContext, input: StaffInput) {
  assertCan(ctx, "staff.manage");
  if (!input.password) throw invalid("Defina una contraseña inicial");
  const passwordHash = await hashPassword(input.password);
  const user = await withSystem(async (tx) => {
    const { tenantId } = ctx;
    await assertWithinLimit(tx, tenantId, "staff");
    if (await tx.user.findUnique({ where: { email: input.email } })) throw conflict("Ya existe una cuenta con ese correo");
    const role = await tx.role.findUniqueOrThrow({ where: { code: input.role } });
    const user = await tx.user.create({
      data: { email: input.email, name: input.name, passwordHash, emailVerifiedAt: emailConfigured() ? null : new Date() },
    });
    const member = await tx.tenantMember.create({ data: { tenantId, userId: user.id, roleId: role.id, status: input.status } });
    const staff = await tx.staff.create({ data: { tenantId, memberId: member.id, phone: input.phone, position: input.position } });
    await setBranches(tx, tenantId, staff.id, input);
    await audit(tx, ctx, "staff.created", "member", member.id, { email: input.email, role: input.role });
    return user;
  });
  if (emailConfigured()) await sendVerificationEmail(user);
  return user;
}

export async function updateStaff(ctx: TenantContext, memberId: string, input: StaffInput) {
  assertCan(ctx, "staff.manage");
  const passwordHash = input.password ? await hashPassword(input.password) : null;
  return withSystem(async (tx) => {
    const { tenantId } = ctx;
    const member = await tx.tenantMember.findFirst({
      where: { id: memberId, tenantId },
      include: { role: true, user: true, staff: true },
    });
    if (!member) throw notFound("El empleado");

    const losesAdmin = member.role.code === "BUSINESS_ADMIN" && (input.role !== "BUSINESS_ADMIN" || input.status !== "ACTIVE");
    if (member.userId === ctx.userId && (losesAdmin || input.status !== "ACTIVE")) {
      throw conflict("No puede quitarse a sí mismo el acceso de administrador");
    }
    if (losesAdmin) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${tenantId}:admins`}))`;
      const others = await tx.tenantMember.count({
        where: { tenantId, status: "ACTIVE", id: { not: memberId }, role: { code: "BUSINESS_ADMIN" } },
      });
      if (others === 0) throw conflict("Debe existir al menos un administrador activo");
    }
    if (member.status !== "ACTIVE" && input.status === "ACTIVE") await assertWithinLimit(tx, tenantId, "staff");
    if (input.email !== member.user.email && (await tx.user.findUnique({ where: { email: input.email } }))) {
      throw conflict("Ya existe una cuenta con ese correo");
    }

    const role = await tx.role.findUniqueOrThrow({ where: { code: input.role } });
    const revokeSessions = Boolean(passwordHash) || role.id !== member.roleId || input.status !== member.status;
    await tx.user.update({
      where: { id: member.userId },
      data: {
        name: input.name,
        email: input.email,
        ...(passwordHash ? { passwordHash } : {}),
        ...(revokeSessions && member.userId !== ctx.userId ? { sessionVersion: { increment: 1 } } : {}),
      },
    });
    await tx.tenantMember.update({ where: { id: memberId }, data: { roleId: role.id, status: input.status } });
    const staff =
      member.staff ?? (await tx.staff.create({ data: { tenantId, memberId } }));
    await tx.staff.update({ where: { id: staff.id }, data: { phone: input.phone, position: input.position } });
    await setBranches(tx, tenantId, staff.id, input);
    await audit(tx, ctx, "staff.updated", "member", memberId, { role: input.role, status: input.status });
  });
}
