"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { z, type ZodType } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action";
import { platformSettingsSchema } from "@/lib/settings";
import * as auth from "@/lib/validations/auth";
import * as business from "@/lib/validations/business";
import { text } from "@/lib/validations/common";
import * as loyalty from "@/lib/validations/loyalty";
import * as platform from "@/lib/validations/platform";
import { ImageField } from "./image-field";
import { controlClass } from "./ui-bits";

/** Los esquemas no son serializables: el servidor indica cuál usar por nombre. */
const SCHEMAS = {
  login: auth.loginSchema,
  register: auth.registerSchema,
  forgot: auth.forgotSchema,
  reset: auth.resetSchema,
  portalLogin: auth.portalLoginSchema,
  portalRegister: auth.portalRegisterSchema,
  portalProfile: auth.portalProfileSchema,
  customer: business.customerSchema,
  branch: business.branchSchema,
  staff: business.staffSchema,
  business: business.businessSchema,
  brand: business.brandSchema,
  program: loyalty.programSchema,
  rule: loyalty.ruleSchema,
  tier: loyalty.tierSchema,
  reward: loyalty.rewardSchema,
  campaign: loyalty.campaignSchema,
  adjust: loyalty.adjustSchema,
  reason: z.object({ reason: text(5, 200) }),
  tenantCreate: platform.tenantCreateSchema,
  tenantEdit: z.object({ tradeName: text(2, 80), category: text(2, 40) }),
  plan: platform.planSchema,
  subscription: platform.subscriptionAdminSchema,
  payment: platform.paymentSchema,
  settings: platformSettingsSchema,
} satisfies Record<string, ZodType>;

export type SchemaName = keyof typeof SCHEMAS;

export type Field = {
  name: string;
  label: string;
  type?: "text" | "email" | "password" | "tel" | "number" | "date" | "color" | "textarea" | "select" | "checkbox" | "multicheck" | "image";
  options?: { value: string; label: string }[];
  placeholder?: string;
  help?: string;
  full?: boolean;
  autoComplete?: string;
};

export type ResourceFormProps = {
  schema: SchemaName;
  fields: Field[];
  action: (values: unknown) => Promise<ActionResult>;
  defaultValues?: Record<string, unknown>;
  /** Añade una clave de idempotencia, renovada tras cada envío correcto. */
  idempotent?: boolean;
  submitLabel?: string;
  columns?: 1 | 2;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
};

const newKey = () =>
  typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

function initialValues(fields: Field[], provided: Record<string, unknown>) {
  const values: Record<string, unknown> = {};
  for (const field of fields) {
    const empty = field.type === "checkbox" ? false : field.type === "multicheck" ? [] : field.type === "color" ? "#1C4E80" : "";
    values[field.name] = provided[field.name] ?? (field.type === "select" ? (field.options?.[0]?.value ?? "") : empty);
  }
  return { ...provided, ...values };
}

export function ResourceForm({
  schema, fields, action, defaultValues = {}, idempotent, submitLabel = "Guardar", columns = 2, resetOnSuccess, onSuccess,
}: ResourceFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [key] = useState(() => (idempotent ? newKey() : undefined));
  const defaults = initialValues(fields, { ...defaultValues, ...(key ? { idempotencyKey: key } : {}) });
  const form = useForm<Record<string, unknown>>({
    // raw: se envían los valores originales; el servidor los vuelve a validar y transformar.
    resolver: zodResolver(SCHEMAS[schema] as never, undefined, { raw: true }) as unknown as Resolver<Record<string, unknown>>,
    defaultValues: defaults,
  });

  const submit = form.handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      const result = await action(values);
      if (!result.ok) {
        setFormError(result.error);
        for (const [name, message] of Object.entries(result.fieldErrors ?? {})) form.setError(name, { message });
        toast.error(result.error);
        return;
      }
      if (result.message) toast.success(result.message);
      if (resetOnSuccess || idempotent) {
        form.reset({ ...(resetOnSuccess ? defaults : values), ...(idempotent ? { idempotencyKey: newKey() } : {}) });
      }
      const redirectTo = (result.data as { redirectTo?: string } | undefined)?.redirectTo;
      if (redirectTo) {
        router.push(redirectTo);
        router.refresh();
      }
      onSuccess?.();
    });
  });

  return (
    <form onSubmit={submit} method="post" noValidate className="grid gap-4">
      <div className={cn("grid gap-4", columns === 2 && "sm:grid-cols-2")}>
        {fields.map((field) => {
          const id = `${schema}-${field.name}`;
          const error = form.formState.errors[field.name]?.message as string | undefined;
          const full = field.full || ["textarea", "multicheck", "image"].includes(field.type ?? "");
          return (
            <div key={field.name} className={cn("grid content-start gap-1.5", full && columns === 2 && "sm:col-span-2")}>
              {field.type === "checkbox" ? (
                <label className="flex items-start gap-2 text-sm">
                  <input id={id} type="checkbox" className="mt-0.5 size-4 accent-primary" {...form.register(field.name)} />
                  <span>{field.label}</span>
                </label>
              ) : (
                <>
                  <Label htmlFor={id}>{field.label}</Label>
                  {field.type === "textarea" ? (
                    <Textarea id={id} rows={3} placeholder={field.placeholder} className="bg-card" {...form.register(field.name)} />
                  ) : field.type === "select" ? (
                    <select id={id} className={controlClass} {...form.register(field.name)}>
                      {field.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : field.type === "multicheck" ? (
                    <Controller control={form.control} name={field.name} render={({ field: control }) => {
                      const selected = (control.value as string[]) ?? [];
                      return (
                        <div id={id} className="flex flex-wrap gap-x-4 gap-y-2">
                          {field.options?.map((o) => (
                            <label key={o.value} className="flex items-center gap-2 text-sm">
                              <input type="checkbox" className="size-4 accent-primary" checked={selected.includes(o.value)}
                                onChange={(e) => control.onChange(e.target.checked ? [...selected, o.value] : selected.filter((v) => v !== o.value))} />
                              {o.label}
                            </label>
                          ))}
                        </div>
                      );
                    }} />
                  ) : field.type === "image" ? (
                    <Controller control={form.control} name={field.name} render={({ field: control }) => (
                      <ImageField id={id} value={(control.value as string) ?? ""} onChange={control.onChange} />
                    )} />
                  ) : (
                    <Input id={id} type={field.type ?? "text"} placeholder={field.placeholder} autoComplete={field.autoComplete}
                      step={field.type === "number" ? "any" : undefined} aria-invalid={Boolean(error)}
                      className={cn("bg-card", field.type === "color" && "h-9 w-24 p-1")} {...form.register(field.name)} />
                  )}
                </>
              )}
              {field.help && !error && <p className="text-xs text-muted-foreground">{field.help}</p>}
              {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
            </div>
          );
        })}
      </div>
      {formError && <p role="alert" className="rounded-md bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{formError}</p>}
      <div className="flex justify-end">
        <Button type="submit" disabled={pending} className={cn(columns === 1 && "w-full")}>
          {pending && <LoaderCircle className="animate-spin" />}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
