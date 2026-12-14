import { z } from 'zod';
import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { LEARNING_PLATFORM_ROLE_CHANGE } from '../../../domain/platform/learning-platform-role';

export type LearningPlatformAuditCursor = {
  readonly id: string;
  readonly occurredAt: Date;
};

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

const cursorSchema = z
  .object({
    id: z.string().min(1).max(LEARNING_PLATFORM_ROLE_CHANGE.MAX_USER_ID_LENGTH),
    occurredAt: z.string().datetime(),
  })
  .strict();

function invalidCursor(): BadRequestException {
  return new BadRequestException(LEARNING_ERRORS.INVALID_PLATFORM_AUDIT_CURSOR);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw invalidCursor();
  }
}

export function encodeLearningPlatformAuditCursor(cursor: LearningPlatformAuditCursor): string {
  const payload = { id: cursor.id, occurredAt: cursor.occurredAt.toISOString() };
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

// Only the canonical encoding is accepted, so one position has exactly one cursor.
export function decodeLearningPlatformAuditCursor(value: string): LearningPlatformAuditCursor {
  if (!BASE64URL_PATTERN.test(value)) throw invalidCursor();
  const decoded = Buffer.from(value, 'base64url').toString('utf8');
  if (Buffer.from(decoded, 'utf8').toString('base64url') !== value) throw invalidCursor();

  const parsed = cursorSchema.safeParse(parseJson(decoded));
  if (!parsed.success) throw invalidCursor();
  return { id: parsed.data.id, occurredAt: new Date(parsed.data.occurredAt) };
}
