export const ROLES = ["CREATOR", "REVIEWER"] as const;
export type Role = (typeof ROLES)[number];

export const STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
] as const;
export type Status = (typeof STATUSES)[number];

export const ACTIONS = ["submit", "approve", "reject", "cancel"] as const;
export type Action = (typeof ACTIONS)[number];

export interface User {
  id: string;
  name: string;
  role: Role;
}

export interface RequestEntity {
  id: string;
  title: string;
  description: string;
  status: Status;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}
