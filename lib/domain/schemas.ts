import { z } from "zod";
import { ACTIONS, STATUSES } from "./types";

export const createRequestSchema = z.object({
  title: z
    .string({ required_error: "title is required" })
    .trim()
    .min(3, "title must be at least 3 characters")
    .max(120, "title must be at most 120 characters"),
  description: z
    .string({ required_error: "description is required" })
    .trim()
    .min(10, "description must be at least 10 characters")
    .max(2000, "description must be at most 2000 characters"),
});
export type CreateRequestInput = z.infer<typeof createRequestSchema>;

export const transitionSchema = z.object({
  action: z.enum(ACTIONS, {
    errorMap: () => ({ message: `action must be one of: ${ACTIONS.join(", ")}` }),
  }),
});

export const listQuerySchema = z.object({
  status: z.enum(STATUSES).optional(),
});

export const idParamSchema = z.string().uuid("id must be a valid UUID");

export const extractSchema = z.object({
  text: z
    .string({ required_error: "text is required" })
    .trim()
    .min(10, "text must be at least 10 characters")
    .max(8000, "text must be at most 8000 characters"),
});
