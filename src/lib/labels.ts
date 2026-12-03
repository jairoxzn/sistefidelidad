export const STATUS: Record<string, { label: string; tone: "green" | "red" | "amber" | "blue" | "gray" }> = {
  ACTIVE: { label: "Activo", tone: "green" },
  INACTIVE: { label: "Inactivo", tone: "gray" },
  DISABLED: { label: "Deshabilitado", tone: "gray" },
  SUSPENDED: { label: "Suspendido", tone: "red" },
  TRIALING: { label: "En prueba", tone: "blue" },
  EXPIRED: { label: "Vencido", tone: "red" },
  CANCELLED: { label: "Cancelado", tone: "gray" },
  PENDING: { label: "Pendiente", tone: "amber" },
  CONFIRMED: { label: "Entregado", tone: "green" },
  APPROVED: { label: "Aprobado", tone: "green" },
  REJECTED: { label: "Rechazado", tone: "red" },
  DRAFT: { label: "Borrador", tone: "gray" },
  PAUSED: { label: "En pausa", tone: "amber" },
  ENDED: { label: "Finalizada", tone: "gray" },
  COMPLETED: { label: "Confirmada", tone: "green" },
  REVERSED: { label: "Revertida", tone: "amber" },
};

export const TRANSACTION_TYPES: Record<string, string> = {
  PURCHASE: "Compra", VISIT: "Visita", REDEMPTION: "Canje", ADJUSTMENT: "Ajuste", BONUS: "Bono",
  REFUND: "Devolución", EXPIRATION: "Vencimiento", REVERSAL: "Reversión",
};

export const PROGRAM_TYPES: Record<string, string> = { POINTS: "Puntos", VISITS: "Visitas", HYBRID: "Híbrido (puntos y visitas)" };

export const REWARD_TYPES: Record<string, string> = {
  FREE_PRODUCT: "Producto gratuito", FREE_SERVICE: "Servicio gratuito", PERCENT_DISCOUNT: "Descuento porcentual",
  FIXED_DISCOUNT: "Descuento fijo", COUPON: "Cupón", GIFT: "Regalo",
};

export const CAMPAIGN_TYPES: Record<string, string> = {
  DOUBLE_POINTS: "Puntos dobles", FIRST_PURCHASE: "Primera compra", BIRTHDAY: "Cumpleaños",
  INACTIVE_CUSTOMERS: "Clientes inactivos", SEASONAL: "Temporada",
};

export const PAYMENT_METHODS: Record<string, string> = {
  CASH: "Efectivo", BANK_TRANSFER: "Transferencia", YAPE: "Yape", PLIN: "Plin", CARD: "Tarjeta", OTHER: "Otro",
};

export const BILLING_CYCLES: Record<string, string> = { MONTHLY: "Mensual", YEARLY: "Anual" };

export const toOptions = (record: Record<string, string>) => Object.entries(record).map(([value, label]) => ({ value, label }));
