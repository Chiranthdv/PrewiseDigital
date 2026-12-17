export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID_TRANSITION"
  | "CONFLICT"
  | "INTERNAL_ERROR";

/** Domain error that maps 1:1 onto an HTTP response. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const Errors = {
  validation: (message: string, details?: unknown) =>
    new AppError(400, "VALIDATION_ERROR", message, details),
  unauthenticated: (message = "Missing or unknown user. Send a valid x-user-id header.") =>
    new AppError(401, "UNAUTHENTICATED", message),
  forbidden: (message: string) => new AppError(403, "FORBIDDEN", message),
  notFound: (message: string) => new AppError(404, "NOT_FOUND", message),
  invalidTransition: (message: string, details?: unknown) =>
    new AppError(409, "INVALID_TRANSITION", message, details),
  conflict: (message: string) => new AppError(409, "CONFLICT", message),
};
