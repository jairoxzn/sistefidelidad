import type { RoleCode } from "@/generated/prisma/enums";

/** Catálogo de permisos. Se sincroniza con las tablas roles/permissions mediante el seed base. */
export const PERMISSIONS = {
  "dashboard.view": "Ver el panel del negocio",
  "customers.view": "Consultar clientes",
  "customers.manage": "Crear y editar clientes",
  "customers.export": "Exportar clientes",
  "operations.register": "Registrar compras y visitas",
  "operations.adjust": "Ajustar puntos manualmente",
  "operations.reverse": "Revertir operaciones",
  "operations.view": "Consultar movimientos",
  "redemptions.manage": "Validar y gestionar canjes",
  "rewards.view": "Consultar recompensas",
  "rewards.manage": "Gestionar recompensas",
  "program.manage": "Configurar el programa de fidelización",
  "campaigns.manage": "Gestionar campañas",
  "branches.view": "Consultar sucursales",
  "branches.manage": "Gestionar sucursales",
  "staff.view": "Consultar empleados",
  "staff.manage": "Gestionar empleados",
  "reports.view": "Consultar reportes",
  "settings.manage": "Configurar la empresa y su marca",
  "subscription.manage": "Gestionar la suscripción",
  "portal.access": "Usar el portal del cliente",
} as const;

export type Permission = keyof typeof PERMISSIONS;

const OPERATOR: Permission[] = [
  "dashboard.view",
  "customers.view",
  "customers.manage",
  "operations.register",
  "operations.view",
  "redemptions.manage",
  "rewards.view",
];

const MANAGER: Permission[] = [
  ...OPERATOR,
  "customers.export",
  "operations.adjust",
  "operations.reverse",
  "branches.view",
  "staff.view",
  "reports.view",
];

export const ROLE_DEFINITIONS: Record<RoleCode, { name: string; permissions: Permission[] }> = {
  SUPERADMIN: { name: "Superadministrador", permissions: [] },
  BUSINESS_ADMIN: {
    name: "Administrador del negocio",
    permissions: (Object.keys(PERMISSIONS) as Permission[]).filter((p) => p !== "portal.access"),
  },
  MANAGER: { name: "Gerente", permissions: MANAGER },
  OPERATOR: { name: "Operador / Cajero", permissions: OPERATOR },
  CUSTOMER: { name: "Cliente", permissions: ["portal.access"] },
};

export const ROLE_LABELS = Object.fromEntries(
  Object.entries(ROLE_DEFINITIONS).map(([code, role]) => [code, role.name]),
) as Record<RoleCode, string>;
