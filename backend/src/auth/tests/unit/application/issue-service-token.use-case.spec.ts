import type { PlatformRoleRepositoryPort } from '../../../application/ports/outgoing/platform-role.repository.port';
import type { ServiceTokenSignerPort } from '../../../application/ports/outgoing/service-token-signer.port';
import { IssueServiceTokenUseCase } from '../../../application/use-cases/commands/issue-service-token.use-case';

describe('IssueServiceTokenUseCase', () => {
  const now = new Date('2026-12-31T10:00:00.700Z');
  const issuedAt = Date.parse('2026-12-31T10:00:00.000Z') / 1000;
  const baseClaims = {
    iss: 'dash-stack-auth',
    aud: 'dash-stack-social',
    sub: 'user-1',
    sessionId: 'session-1',
    iat: issuedAt,
    exp: issuedAt + 300,
  };
  const platformRoles: jest.Mocked<PlatformRoleRepositoryPort> = { findByUserId: jest.fn() };
  const signer: jest.Mocked<ServiceTokenSignerPort> = { sign: jest.fn(), getPublicKeys: jest.fn() };
  const useCase = new IssueServiceTokenUseCase(platformRoles, signer);

  beforeEach(() => {
    jest.useFakeTimers({ now });
    jest.resetAllMocks();
    signer.sign.mockReturnValue('signed-token');
  });
  afterEach(() => jest.useRealTimers());

  it('should_issue_a_five_minute_token_without_a_role_claim_when_user_has_no_role', async () => {
    platformRoles.findByUserId.mockResolvedValue(null);

    await expect(useCase.execute({ userId: 'user-1', sessionId: 'session-1' })).resolves.toEqual({
      token: 'signed-token',
      expiresAt: new Date('2026-12-31T10:05:00.000Z'),
    });
    expect(signer.sign.mock.calls).toStrictEqual([[baseClaims]]);
  });

  it('should_read_the_platform_role_on_every_issue', async () => {
    platformRoles.findByUserId
      .mockResolvedValueOnce('MODERATOR')
      .mockResolvedValueOnce('PLATFORM_ADMIN');

    await useCase.execute({ userId: 'user-1', sessionId: 'session-1' });
    await useCase.execute({ userId: 'user-1', sessionId: 'session-1' });

    expect(signer.sign.mock.calls).toStrictEqual([
      [{ ...baseClaims, platformRole: 'MODERATOR' }],
      [{ ...baseClaims, platformRole: 'PLATFORM_ADMIN' }],
    ]);
  });

  it('should_not_sign_when_the_role_cannot_be_read', async () => {
    platformRoles.findByUserId.mockRejectedValue(new Error('database unavailable'));

    await expect(useCase.execute({ userId: 'user-1', sessionId: 'session-1' })).rejects.toThrow(
      'database unavailable',
    );
    expect(signer.sign).not.toHaveBeenCalled();
  });
});
