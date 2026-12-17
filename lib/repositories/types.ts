import type { RequestEntity, Status, User } from "@/lib/domain/types";

/** Storage abstraction: business logic never knows if it's memory or Postgres. */
export interface Repository {
  listUsers(): Promise<User[]>;
  getUser(id: string): Promise<User | null>;
  listRequests(): Promise<RequestEntity[]>;
  getRequest(id: string): Promise<RequestEntity | null>;
  createRequest(input: {
    title: string;
    description: string;
    createdBy: string;
  }): Promise<RequestEntity>;
  /**
   * Compare-and-set: updates only if the row is still in `expected` status.
   * Returns null when the status changed underneath us (lost race).
   */
  updateStatus(id: string, expected: Status, next: Status): Promise<RequestEntity | null>;
}
