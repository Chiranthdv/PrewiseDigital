import { Errors } from "@/lib/errors";
import type { Action, Role, Status } from "./types";

interface TransitionRule {
  from: readonly Status[];
  to: Status;
  roles: readonly Role[];
}

/**
 * Single source of truth for the workflow.
 *
 *   DRAFT ──submit──▶ SUBMITTED ──approve──▶ APPROVED
 *     │                   ├──────reject───▶ REJECTED
 *     └────cancel────▶ CANCELLED ◀──cancel──┘
 *
 * APPROVED, REJECTED and CANCELLED are terminal.
 */
export const TRANSITION_RULES: Record<Action, TransitionRule> = {
  submit: { from: ["DRAFT"], to: "SUBMITTED", roles: ["CREATOR"] },
  approve: { from: ["SUBMITTED"], to: "APPROVED", roles: ["REVIEWER"] },
  reject: { from: ["SUBMITTED"], to: "REJECTED", roles: ["REVIEWER"] },
  cancel: { from: ["DRAFT", "SUBMITTED"], to: "CANCELLED", roles: ["CREATOR"] },
};

const NO_CANCEL_MESSAGES: Partial<Record<Status, string>> = {
  APPROVED: "An approved request can no longer be cancelled.",
  REJECTED: "A rejected request is final and cannot be cancelled.",
  CANCELLED: "This request is already cancelled.",
};

/**
 * Centralized transition validation.
 * Checks the role first (403), then the current state (409).
 * Returns the next status, or throws an AppError.
 */
export function validateTransition(params: {
  current: Status;
  action: Action;
  role: Role;
}): Status {
  const { current, action, role } = params;
  const rule = TRANSITION_RULES[action];

  if (!rule.roles.includes(role)) {
    throw Errors.forbidden(
      `Role ${role} is not allowed to ${action} a request. Allowed: ${rule.roles.join(", ")}.`,
    );
  }

  if (!rule.from.includes(current)) {
    const message =
      (action === "cancel" && NO_CANCEL_MESSAGES[current]) ||
      `Cannot ${action} a request that is ${current}. It must be ${rule.from.join(" or ")}.`;
    throw Errors.invalidTransition(message, {
      current,
      action,
      allowedFrom: rule.from,
    });
  }

  return rule.to;
}

/** Actions the given role may attempt from the given status (used by the UI). */
export function availableActions(status: Status, role: Role): Action[] {
  return (Object.keys(TRANSITION_RULES) as Action[]).filter((a) => {
    const rule = TRANSITION_RULES[a];
    return rule.roles.includes(role) && rule.from.includes(status);
  });
}
