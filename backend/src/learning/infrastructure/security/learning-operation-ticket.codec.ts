import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { ConflictException, UnauthorizedException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import type {
  LearningOperationTicketClaims,
  LearningOperationTicketScope,
  LearningOperationTicketVerificationOptions,
  NewLearningOperationTicket,
} from '../../application/ports/learning-operation-ticket.port';
const MAX_TICKET_LIFETIME_MS = 12 * 60 * 60 * 1_000;
const MAX_TICKET_LENGTH = 4_096;

const claimsSchema = z
  .object({
    ticketVersion: z.literal(1),
    keyVersion: z.string().min(1).max(32),
    principalKind: z.enum(['USER', 'GUEST']),
    principalId: z.string().min(1).max(256),
    operationName: z.enum([
      'OPEN_TEST',
      'OPEN_TOPIC',
      'OPEN_TOPIC_EXERCISE',
      'PUBLISH_TEST',
      'PUBLISH_TOPIC',
      'CHANGE_TEST_VISIBILITY',
      'CHANGE_TOPIC_VISIBILITY',
      'SUBMIT_TEST',
    ]),
    resourceId: z.string().min(1).max(256),
    nonce: z.string().min(16).max(128),
    payloadHash: z.string().regex(/^[a-f0-9]{64}$/),
    issuedAt: z.number().int().nonnegative().safe(),
    admissionDeadline: z.number().int().positive().safe(),
  })
  .strict();

export class LearningOperationTicketCodec {
  constructor(
    private readonly keys: ReadonlyMap<string, Buffer>,
    private readonly activeKeyVersion: string,
  ) {
    const activeKey = keys.get(activeKeyVersion);
    if (!activeKey || activeKey.byteLength < 32) {
      throw new Error('Learning operation signing key must contain at least 32 bytes');
    }
  }

  issue(input: NewLearningOperationTicket): string {
    const claims = claimsSchema.parse({
      ...input,
      ticketVersion: 1,
      keyVersion: this.activeKeyVersion,
    });
    this.validateLifetime(claims.issuedAt, claims.admissionDeadline);
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
    const signature = this.sign(payload, this.activeKeyVersion).toString('base64url');
    return `${payload}.${signature}`;
  }

  verify(
    ticket: string,
    expected: LearningOperationTicketScope,
    now = Date.now(),
    options: LearningOperationTicketVerificationOptions = {},
  ): LearningOperationTicketClaims {
    if (ticket.length === 0 || ticket.length > MAX_TICKET_LENGTH) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }

    const parts = ticket.split('.');
    if (parts.length !== 2 || parts.some((part) => part.length === 0)) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }

    const [encodedClaims, encodedSignature] = parts;
    const payloadBytes = this.decodeBase64Url(encodedClaims);
    const signature = this.decodeBase64Url(encodedSignature);
    let untrustedClaims: unknown;
    try {
      untrustedClaims = JSON.parse(payloadBytes.toString('utf8'));
    } catch {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }

    const parsed = claimsSchema.safeParse(untrustedClaims);
    if (!parsed.success) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }
    const claims = parsed.data;
    this.validateLifetime(claims.issuedAt, claims.admissionDeadline);

    const key = this.keys.get(claims.keyVersion);
    if (!key) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }
    const expectedSignature = createHmac('sha256', key).update(encodedClaims).digest();
    if (
      signature.byteLength !== expectedSignature.byteLength ||
      !timingSafeEqual(signature, expectedSignature)
    ) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }

    if (
      (claims.admissionDeadline <= now && !options.allowExpiredForReceiptReplay) ||
      claims.issuedAt > now
    ) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }

    if (
      (expected.principalKind !== undefined && claims.principalKind !== expected.principalKind) ||
      (expected.principalId !== undefined && claims.principalId !== expected.principalId) ||
      (expected.operationName !== undefined && claims.operationName !== expected.operationName) ||
      (expected.resourceId !== undefined && claims.resourceId !== expected.resourceId)
    ) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }
    if (expected.payloadHash !== undefined && claims.payloadHash !== expected.payloadHash) {
      throw new ConflictException(LEARNING_ERRORS.OPERATION_TICKET_PAYLOAD_CONFLICT);
    }

    return claims;
  }

  deriveCapability(
    domain: 'opening' | 'result',
    resourceId: string,
    nonce: string,
    keyVersion: string,
  ): string {
    const key = this.keys.get(keyVersion);
    if (!key) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }
    return createHmac('sha256', key)
      .update(`learning-capability\0${domain}\0${resourceId}\0${nonce}`)
      .digest('base64url');
  }

  hashCapability(capability: string): string {
    return createHash('sha256').update(capability).digest('hex');
  }

  private sign(payload: string, keyVersion: string): Buffer {
    const key = this.keys.get(keyVersion);
    if (!key) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }
    return createHmac('sha256', key).update(payload).digest();
  }

  private decodeBase64Url(value: string): Buffer {
    const decoded = Buffer.from(value, 'base64url');
    if (decoded.toString('base64url') !== value) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }
    return decoded;
  }

  private validateLifetime(issuedAt: number, admissionDeadline: number): void {
    const lifetime = admissionDeadline - issuedAt;
    if (lifetime <= 0 || lifetime > MAX_TICKET_LIFETIME_MS) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }
  }
}
