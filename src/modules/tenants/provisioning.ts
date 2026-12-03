/** Alta de un negocio: empresa, administrador, sucursal, programa, reglas y prueba. */
import { withSystem, type Tx } from "@/lib/prisma";
import { conflict } from "@/lib/errors";
import { hashPassword } from "@/lib/utils/crypto";
import { addDays, slugify } from "@/lib/utils/format";
import { getPlatformSettings } from "@/lib/settings";

export type NewTenant = {
  tradeName: string;
  category: string;
  ownerName: string;
  ownerEmail: string;
  ownerPassword: string;
  planId?: string;
  emailVerified?: boolean;
  actor?: { userId: string; name: string };
};

async function uniqueSlug(tx: Tx, name: string): Promise<string> {
  const base = slugify(name) || "negocio";
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    if (!(await tx.tenant.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export async function createTenantWithOwner(input: NewTenant) {
  const passwordHash = await hashPassword(input.ownerPassword);
  return withSystem(async (tx) => {
    if (await tx.user.findUnique({ where: { email: input.ownerEmail } })) {
      throw conflict("Ya existe una cuenta con ese correo");
    }
    const plan = input.planId
      ? await tx.plan.findFirst({ where: { id: input.planId, isActive: true } })
      : await tx.plan.findFirst({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
    if (!plan) throw conflict("No hay planes activos configurados");
    const role = await tx.role.findUniqueOrThrow({ where: { code: "BUSINESS_ADMIN" } });
    const { trialDays } = await getPlatformSettings(tx);
    const now = new Date();

    const tenant = await tx.tenant.create({
      data: {
        slug: await uniqueSlug(tx, input.tradeName),
        tradeName: input.tradeName,
        category: input.category,
        programName: `Club ${input.tradeName}`,
      },
    });
    const tenantId = tenant.id;
    const user = await tx.user.create({
      data: {
        email: input.ownerEmail,
        name: input.ownerName,
        passwordHash,
        emailVerifiedAt: input.emailVerified ? now : null,
      },
    });
    const member = await tx.tenantMember.create({ data: { tenantId, userId: user.id, roleId: role.id } });
    const branch = await tx.branch.create({ data: { tenantId, name: "Sucursal principal" } });
    const staff = await tx.staff.create({ data: { tenantId, memberId: member.id, position: "Propietario" } });
    await tx.staffBranch.create({ data: { tenantId, staffId: staff.id, branchId: branch.id } });
    const program = await tx.loyaltyProgram.create({ data: { tenantId, name: `Club ${input.tradeName}` } });
    await tx.loyaltyRule.create({ data: { tenantId, programId: program.id, version: 1, createdById: user.id } });
    await tx.subscription.create({
      data: {
        tenantId,
        planId: plan.id,
        status: "TRIALING",
        price: plan.priceMonthly ?? 0,
        currentPeriodStart: now,
        currentPeriodEnd: addDays(now, trialDays),
      },
    });
    await tx.auditLog.create({
      data: {
        tenantId,
        userId: input.actor?.userId ?? user.id,
        actorName: input.actor?.name ?? user.name,
        action: "tenant.created",
        entity: "tenant",
        entityId: tenantId,
      },
    });
    return { tenant, user, branch, program };
  });
}
