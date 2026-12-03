export type ErrorCode =
  | "VALIDATION"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INSUFFICIENT_BALANCE"
  | "OUT_OF_STOCK"
  | "LIMIT_REACHED"
  | "RATE_LIMITED"
  | "SUBSCRIPTION_INACTIVE";

/** Error de negocio cuyo mensaje es seguro mostrar al usuario. */
export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound = (what: string) => new AppError("NOT_FOUND", `${what} no existe`);
export const forbidden = (message = "No tiene permiso para esta acción") => new AppError("FORBIDDEN", message);
export const conflict = (message: string) => new AppError("CONFLICT", message);
export const invalid = (message: string) => new AppError("VALIDATION", message);

export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2002";
}
