import {
  ConflictException,
  UnauthorizedException,
} from '../../../../common/exceptions/domain.exception';
import { LearningOperationTicketCodec } from '../../../infrastructure/security/learning-operation-ticket.codec';

const keyBytes = Buffer.from('0123456789abcdef0123456789abcdef');
const keyRing = new Map([
  ['v1', keyBytes],
  ['v2', Buffer.from('abcdef0123456789abcdef0123456789')],
]);
const claims = {
  principalKind: 'GUEST' as const,
  principalId: 'guest-opaque-id',
  operationName: 'OPEN_TEST' as const,
  resourceId: 'test-1',
  nonce: 'unique-operation-nonce',
  payloadHash: 'a'.repeat(64),
  issuedAt: 1_800_000_000_000,
  admissionDeadline: 1_800_043_200_000,
};

describe('LearningOperationTicketCodec', () => {
  let codec: LearningOperationTicketCodec;

  beforeEach(() => {
    codec = new LearningOperationTicketCodec(keyRing, 'v2');
  });

  it('should_sign_and_verify_a_ticket_with_its_key_version_and_bound_scope', () => {
    const ticket = codec.issue(claims);

    expect(
      codec.verify(
        ticket,
        {
          principalKind: claims.principalKind,
          principalId: claims.principalId,
          operationName: claims.operationName,
          resourceId: claims.resourceId,
          payloadHash: claims.payloadHash,
        },
        claims.issuedAt + 1,
      ),
    ).toEqual({ ...claims, keyVersion: 'v2', ticketVersion: 1 });
  });

  it('should_verify_a_ticket_signed_by_a_retained_previous_key', () => {
    const oldKeyCodec = new LearningOperationTicketCodec(keyRing, 'v1');
    const ticket = oldKeyCodec.issue(claims);

    expect(
      codec.verify(
        ticket,
        {
          principalKind: claims.principalKind,
          principalId: claims.principalId,
          operationName: claims.operationName,
          resourceId: claims.resourceId,
          payloadHash: claims.payloadHash,
        },
        claims.issuedAt + 1,
      ).keyVersion,
    ).toBe('v1');
  });

  it('should_reject_a_ticket_with_a_modified_signature', () => {
    const ticket = codec.issue(claims);
    const [payload, signature] = ticket.split('.');
    const modified = `${payload}.${signature.slice(0, -1)}${signature.endsWith('a') ? 'b' : 'a'}`;

    expect(() =>
      codec.verify(
        modified,
        {
          principalKind: claims.principalKind,
          principalId: claims.principalId,
          operationName: claims.operationName,
          resourceId: claims.resourceId,
          payloadHash: claims.payloadHash,
        },
        claims.issuedAt + 1,
      ),
    ).toThrow(UnauthorizedException);
  });

  it('should_reject_a_ticket_after_its_admission_deadline', () => {
    const ticket = codec.issue(claims);

    expect(() =>
      codec.verify(
        ticket,
        {
          principalKind: claims.principalKind,
          principalId: claims.principalId,
          operationName: claims.operationName,
          resourceId: claims.resourceId,
          payloadHash: claims.payloadHash,
        },
        claims.admissionDeadline,
      ),
    ).toThrow(UnauthorizedException);
  });

  it('should_allow_an_expired_ticket_to_be_checked_only_for_receipt_replay', () => {
    const ticket = codec.issue(claims);

    expect(
      codec.verify(
        ticket,
        {
          principalKind: claims.principalKind,
          principalId: claims.principalId,
          operationName: claims.operationName,
          resourceId: claims.resourceId,
          payloadHash: claims.payloadHash,
        },
        claims.admissionDeadline,
        { allowExpiredForReceiptReplay: true },
      ),
    ).toMatchObject({ nonce: claims.nonce });
  });

  it('should_conflict_when_a_ticket_is_reused_with_a_different_payload', () => {
    const ticket = codec.issue(claims);

    expect(() =>
      codec.verify(
        ticket,
        {
          principalKind: claims.principalKind,
          principalId: claims.principalId,
          operationName: claims.operationName,
          resourceId: claims.resourceId,
          payloadHash: 'b'.repeat(64),
        },
        claims.issuedAt + 1,
      ),
    ).toThrow(ConflictException);
  });

  it('should_derive_stable_capabilities_with_separate_domains', () => {
    const openingCapability = codec.deriveCapability('opening', 'opening-1', claims.nonce, 'v2');

    expect(openingCapability).toBe(
      codec.deriveCapability('opening', 'opening-1', claims.nonce, 'v2'),
    );
    expect(openingCapability).not.toBe(
      codec.deriveCapability('result', 'opening-1', claims.nonce, 'v2'),
    );
  });
});
