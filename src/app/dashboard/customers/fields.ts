import type { Field } from "@/components/shared/resource-form";

export const CUSTOMER_FIELDS: Field[] = [
  { name: "firstName", label: "Nombres" },
  { name: "lastName", label: "Apellidos" },
  { name: "phone", label: "Teléfono", type: "tel", help: "Identifica al cliente en su negocio" },
  { name: "email", label: "Correo (opcional)", type: "email" },
  { name: "documentId", label: "DNI (opcional)" },
  { name: "birthDate", label: "Fecha de nacimiento (opcional)", type: "date" },
  { name: "status", label: "Estado", type: "select", options: [{ value: "ACTIVE", label: "Activo" }, { value: "INACTIVE", label: "Inactivo" }] },
  { name: "consentEmail", label: "Autoriza promociones por correo", type: "checkbox" },
  { name: "consentWhatsapp", label: "Autoriza promociones por WhatsApp", type: "checkbox" },
];
