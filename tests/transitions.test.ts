import { describe, expect, it } from "vitest";
import { availableActions, validateTransition } from "@/lib/domain/transitions";
import { ACTIONS, ROLES, STATUSES } from "@/lib/domain/types";
import { AppError } from "@/lib/errors";

describe("validateTransition", () => {
  it("allows the happy paths", () => {
    expect(validateTransition({ current: "DRAFT", action: "submit", role: "CREATOR" })).toBe("SUBMITTED");
    expect(validateTransition({ current: "SUBMITTED", action: "approve", role: "REVIEWER" })).toBe("APPROVED");
    expect(validateTransition({ current: "SUBMITTED", action: "reject", role: "REVIEWER" })).toBe("REJECTED");
    expect(validateTransition({ current: "DRAFT", action: "cancel", role: "CREATOR" })).toBe("CANCELLED");
    expect(validateTransition({ current: "SUBMITTED", action: "cancel", role: "CREATOR" })).toBe("CANCELLED");
  });

  it("blocks wrong roles with 403", () => {
    for (const [current, action, role] of [
      ["DRAFT", "submit", "REVIEWER"],
      ["SUBMITTED", "approve", "CREATOR"],
      ["SUBMITTED", "reject", "CREATOR"],
      ["SUBMITTED", "cancel", "REVIEWER"],
    ] as const) {
      try {
        validateTransition({ current, action, role });
        throw new Error("should have thrown");
      } catch (e) {
        expect((e as AppError).status).toBe(403);
      }
    }
  });

  it("blocks invalid states with 409", () => {
    for (const [current, action, role] of [
      ["APPROVED", "cancel", "CREATOR"],
      ["DRAFT", "approve", "REVIEWER"],
      ["SUBMITTED", "submit", "CREATOR"],
      ["REJECTED", "approve", "REVIEWER"],
      ["CANCELLED", "submit", "CREATOR"],
    ] as const) {
      try {
        validateTransition({ current, action, role });
        throw new Error("should have thrown");
      } catch (e) {
        expect((e as AppError).status).toBe(409);
        expect((e as AppError).code).toBe("INVALID_TRANSITION");
      }
    }
  });

  it("gives a clear message when cancelling an approved request", () => {
    expect(() => validateTransition({ current: "APPROVED", action: "cancel", role: "CREATOR" })).toThrow(
      /approved request can no longer be cancelled/i,
    );
  });

  it("availableActions agrees with validateTransition for every combination", () => {
    for (const s of STATUSES)
      for (const r of ROLES)
        for (const a of ACTIONS) {
          let allowed = true;
          try {
            validateTransition({ current: s, action: a, role: r });
          } catch {
            allowed = false;
          }
          expect(availableActions(s, r).includes(a)).toBe(allowed);
        }
  });
});
