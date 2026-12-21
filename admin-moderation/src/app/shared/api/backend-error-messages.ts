import { ERROR_CODES, type ErrorCode } from './error-codes'

/**
 * The backend's GraphQL errors carry a generic `extensions.code` (`FORBIDDEN`, `NOT_FOUND`,
 * `BAD_REQUEST`…, from `DomainExceptionFilter`) and the specific reason only as the message, one of
 * `LEARNING_ERRORS` in `backend/src/learning/domain/constant/learning-errors.ts`. This table maps
 * those messages back to the codes of the design README, so role, self-moderation and review codes
 * work against the real API. Copied, not imported (TD-009); keep the texts in sync.
 */
export const BACKEND_MESSAGE_CODES: ReadonlyMap<string, ErrorCode> = new Map<string, ErrorCode>([
  [
    'Platform administrator role required for private content',
    ERROR_CODES.PRIVATE_REVIEW_REQUIRES_ADMIN,
  ],
  [
    'Moderation review reason must be 8 to 500 characters',
    ERROR_CODES.INVALID_MODERATION_REVIEW_REASON,
  ],
  [
    'Staff cannot review retained content related to their own case',
    ERROR_CODES.SELF_MODERATION_REVIEW,
  ],
  [
    'Staff cannot review retained topic content related to their own case',
    ERROR_CODES.SELF_MODERATION_TOPIC_REVIEW,
  ],
  ['Learning platform moderation role required', ERROR_CODES.MODERATION_ROLE_REQUIRED],
  [
    'Senior moderator role required for lineage preview',
    ERROR_CODES.SENIOR_MODERATION_ROLE_REQUIRED,
  ],
  [
    'Senior moderator role required to block a test lineage',
    ERROR_CODES.SENIOR_MODERATION_ROLE_REQUIRED_FOR_BLOCK,
  ],
  [
    'Senior moderator role required to resolve a moderation case',
    ERROR_CODES.SENIOR_MODERATION_ROLE_REQUIRED_FOR_RESOLUTION,
  ],
  [
    'Staff cannot preview a lineage containing their own test',
    ERROR_CODES.SELF_OWNED_LINEAGE_PREVIEW,
  ],
  [
    'Staff cannot preview content related to a case they opened',
    ERROR_CODES.SELF_CASE_LINEAGE_PREVIEW,
  ],
  ['Staff cannot block a lineage containing their own test', ERROR_CODES.SELF_OWNED_LINEAGE_BLOCK],
  ['Staff cannot adjudicate a case they opened', ERROR_CODES.SELF_CASE_LINEAGE_BLOCK],
  [
    'Part of this lineage is already blocked; continue in the existing moderation case',
    ERROR_CODES.LINEAGE_ALREADY_BLOCKED,
  ],
  [
    'Lineage changed; refresh the impact preview before blocking',
    ERROR_CODES.LINEAGE_BLOCK_SCOPE_CHANGED,
  ],
  [
    'Lineage membership changed; refresh the impact preview',
    ERROR_CODES.LINEAGE_BLOCK_MEMBERSHIP_CHANGED,
  ],
  ['Learning moderation case not found', ERROR_CODES.MODERATION_CASE_NOT_FOUND],
  ['Only open moderation cases can be resolved', ERROR_CODES.MODERATION_CASE_NOT_OPEN],
  ['Staff cannot resolve a moderation case they opened', ERROR_CODES.SELF_OPENED_CASE_RESOLUTION],
  [
    'Staff cannot resolve a case concerning their own content',
    ERROR_CODES.SELF_OWNED_CASE_RESOLUTION,
  ],
  ['Moderation case scope cannot be resolved', ERROR_CODES.MODERATION_CASE_SCOPE_UNRESOLVABLE],
  [
    'Content with an open moderation case or active restriction cannot be permanently deleted',
    ERROR_CODES.CONTENT_PURGE_UNDER_MODERATION,
  ],
  [
    'Content retained as moderation evidence cannot be permanently deleted yet',
    ERROR_CODES.CONTENT_PURGE_RETAINED_AS_EVIDENCE,
  ],
  [
    'Test is part of the current version of a live topic; remove it from the topic first',
    ERROR_CODES.CONTENT_PURGE_PINNED_IN_TOPIC,
  ],
  ['Staff cannot permanently delete their own content', ERROR_CODES.SELF_OWNED_CONTENT_PURGE],
  [
    'Platform administrator role required to permanently delete learning content',
    ERROR_CODES.PLATFORM_ADMIN_ROLE_REQUIRED_FOR_PURGE,
  ],
  ['Target account not found', ERROR_CODES.PLATFORM_ROLE_TARGET_NOT_FOUND],
  [
    'Platform role assignment changed; reload before retrying',
    ERROR_CODES.PLATFORM_ROLE_REVISION_CONFLICT,
  ],
  ['The last platform administrator cannot be removed', ERROR_CODES.LAST_PLATFORM_ADMIN],
  ['Invalid platform role change request', ERROR_CODES.INVALID_PLATFORM_ROLE_CHANGE],
  ['Invalid platform role revocation request', ERROR_CODES.INVALID_PLATFORM_ROLE_REVOCATION],
  ['Platform administrator role required', ERROR_CODES.PLATFORM_ADMIN_REQUIRED],
])

/**
 * The specific code for a backend error: a known `LEARNING_ERRORS` message wins over the generic
 * `extensions.code`; anything else keeps the code it arrived with.
 */
export function resolveErrorCode(code: string | undefined, message: string): string | undefined {
  return BACKEND_MESSAGE_CODES.get(message) ?? code
}
