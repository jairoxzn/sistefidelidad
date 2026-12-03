"use server";

import { runAction } from "@/lib/action";
import { requireStaff } from "@/lib/tenant-context";
import { brandSchema, branchSchema, businessSchema, staffSchema } from "@/lib/validations/business";
import { uuid } from "@/lib/validations/common";
import { createBranch, updateBranch } from "@/modules/branches/service";
import { createStaff, updateStaff } from "@/modules/staff/service";
import { updateBrand, updateBusiness } from "@/modules/tenants/service";

export async function saveBusinessAction(values: unknown) {
  return runAction(businessSchema, values, async (data) => {
    const { ctx } = await requireStaff("settings.manage");
    await updateBusiness(ctx, data);
  }, "Datos de la empresa guardados");
}

export async function saveBrandAction(values: unknown) {
  return runAction(brandSchema, values, async (data) => {
    const { ctx } = await requireStaff("settings.manage");
    await updateBrand(ctx, data);
  }, "Identidad visual actualizada");
}

export async function saveBranchAction(id: string | null, values: unknown) {
  return runAction(branchSchema, values, async (data) => {
    const { ctx } = await requireStaff("branches.manage");
    if (id) await updateBranch(ctx, uuid.parse(id), data);
    else await createBranch(ctx, data);
  }, "Sucursal guardada");
}

export async function saveStaffAction(id: string | null, values: unknown) {
  return runAction(staffSchema, values, async (data) => {
    const { ctx } = await requireStaff("staff.manage");
    if (id) await updateStaff(ctx, uuid.parse(id), data);
    else await createStaff(ctx, data);
  }, "Empleado guardado");
}
