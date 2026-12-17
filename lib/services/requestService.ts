import type { CreateRequestInput } from "@/lib/domain/schemas";
import { validateTransition } from "@/lib/domain/transitions";
import type { Action, RequestEntity, Status, User } from "@/lib/domain/types";
import { Errors } from "@/lib/errors";
import type { Repository } from "@/lib/repositories/types";

/**
 * Business logic. Knows nothing about HTTP (no Request/Response objects),
 * which keeps it unit-testable and separate from the API layer.
 *
 * Visibility rules:
 *  - Creators see only their own requests.
 *  - Reviewers see every request except drafts (drafts are private to the creator).
 */
export class RequestService {
  constructor(private readonly repo: Repository) {}

  private canSee(user: User, r: RequestEntity) {
    return user.role === "CREATOR" ? r.createdBy === user.id : r.status !== "DRAFT";
  }

  async list(user: User, status?: Status): Promise<RequestEntity[]> {
    const all = await this.repo.listRequests();
    return all.filter((r) => this.canSee(user, r) && (!status || r.status === status));
  }

  async get(user: User, id: string): Promise<RequestEntity> {
    const r = await this.repo.getRequest(id);
    if (!r) throw Errors.notFound("Request not found.");
    if (user.role === "CREATOR" && r.createdBy !== user.id) {
      throw Errors.forbidden("You can only view your own requests.");
    }
    if (!this.canSee(user, r)) throw Errors.notFound("Request not found."); // hide drafts from reviewers
    return r;
  }

  async create(user: User, input: CreateRequestInput): Promise<RequestEntity> {
    if (user.role !== "CREATOR") throw Errors.forbidden("Only Creators can create requests.");
    return this.repo.createRequest({ ...input, createdBy: user.id });
  }

  async transition(user: User, id: string, action: Action): Promise<RequestEntity> {
    const request = await this.get(user, id);

    // Creators may only act on their own requests.
    if (user.role === "CREATOR" && request.createdBy !== user.id) {
      throw Errors.forbidden("You can only act on your own requests.");
    }

    const next = validateTransition({ current: request.status, action, role: user.role });

    const updated = await this.repo.updateStatus(id, request.status, next);
    if (!updated) {
      throw Errors.conflict("The request was modified by someone else. Refresh and try again.");
    }
    return updated;
  }
}
