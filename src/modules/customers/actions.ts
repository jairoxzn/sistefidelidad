"use server";

import { runAction } from "@/lib/action";
import { requireStaff } from "@/lib/tenant-context";
import { customerSchema } from "@/lib/validations/business";
import { uuid } from "@/lib/validations/common";
import { createCustomer, issueActivationCode, updateCustomer } from "@/modules/customers/service";
import { regenerateCard } from "@/services/qr-service";

export async function saveCustomerAction(id: string | null, values: unknown) {
  return runAction(customerSchema, values, async (data) => {
    const { ctx } = await requireStaff("customers.manage");
    const customer = id ? await updateCustomer(ctx, uuid.parse(id), data) : await createCustomer(ctx, data);
    return { id: customer.id };
  }, id ? "Cliente actualizado" : "Cliente registrado");
}

export async function activationCodeAction(customerId: string) {
  return runAction(uuid, customerId, async (id) => {
    const { ctx } = await requireStaff("customers.manage");
    return issueActivationCode(ctx, id);
  });
}

export async function regenerateCardAction(customerId: string) {
  return runAction(uuid, customerId, async (id) => {
    const { ctx } = await requireStaff("customers.manage");
    await regenerateCard(ctx, id);
  }, "Tarjeta anterior revocada y nueva emitida");
}
