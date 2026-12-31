import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import cookieParser from 'cookie-parser';
import { config } from 'dotenv';
import { DomainExceptionFilter } from '../../../common/filters/domain-exception.filter';
import { CsrfOriginGuard } from '../../../common/guards/csrf-origin.guard';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import type { ServiceTokenClaims } from '../../application/ports/outgoing/service-token-signer.port';
import { ManageSessionsUseCase } from '../../application/use-cases/manage-sessions.use-case';
import { IssueServiceTokenUseCase } from '../../application/use-cases/commands/issue-service-token.use-case';
import { GetServiceTokenKeysUseCase } from '../../application/use-cases/queries/get-service-token-keys.use-case';
import { ValidateUserUseCase } from '../../application/use-cases/queries/validate-user.use-case';
import { PrismaAuthSessionRepository } from '../../infrastructure/persistence/prisma-auth-session.repository';
import { PrismaPlatformRoleRepository } from '../../infrastructure/persistence/prisma-platform-role.repository';
import { PrismaSessionManagementRepository } from '../../infrastructure/persistence/prisma-session-management.repository';
import { PrismaUserRepository } from '../../infrastructure/persistence/prisma-user.repository';
import { Es256ServiceTokenSignerAdapter } from '../../infrastructure/security/es256-service-token-signer.adapter';
import { PostgresThrottlerStorage } from '../../infrastructure/throttling/postgres-throttler-storage';
import { ServiceTokenController } from '../../presentation/controllers/service-token.controller';
import { SessionsController } from '../../presentation/controllers/sessions.controller';
import type {
  JsonWebKeySetResponseDto,
  ServiceTokenResponseDto,
} from '../../presentation/dto/service-token.dto';
import { JwtAuthGuard } from '../../presentation/guards/jwt-auth.guard';
import { JwtStrategy } from '../../presentation/guards/jwt.strategy';
import { SERVICE_TOKEN } from '../../shared/constants/service-token.constants';
import { createServiceTokenPrivateKey } from '../fixtures/service-token-keys';

config({ path: resolve(__dirname, '../../../../.env'), quiet: true });
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');

const ACCESS_SECRET = 'service-token-integration-access-secret';
const TRUSTED_ORIGIN = 'https://app.example.test';

describe('Service token HTTP with PostgreSQL', () => {
  let database: IsolatedPostgres;
  let app: INestApplication;
  let origin: string;
  let userId: string;
  let sessionId: string;
  const jwt = new JwtService({ secret: ACCESS_SECRET });

  const accessToken = () =>
    jwt.sign(
      { userId, sessionId, tokenUse: 'access' },
      { expiresIn: '1m', issuer: 'dash-stack-auth', audience: 'dash-stack-api' },
    );
  const requestToken = (headers: Record<string, string>) =>
    fetch(`${origin}/auth/service-token`, { method: 'POST', headers });
  const requestWithBearer = () => requestToken({ authorization: `Bearer ${accessToken()}` });
  const issueToken = async (): Promise<ServiceTokenResponseDto> => {
    const response = await requestWithBearer();
    expect(response.status).toBe(200);
    return (await response.json()) as ServiceTokenResponseDto;
  };

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    const { prisma } = database;
    const sessions = new PrismaAuthSessionRepository(prisma);
    const module = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        ThrottlerModule.forRoot({
          throttlers: [{ name: 'default', ttl: 60_000, limit: 600 }],
          storage: new PostgresThrottlerStorage(prisma),
        }),
      ],
      controllers: [ServiceTokenController, SessionsController],
      providers: [
        IssueServiceTokenUseCase,
        GetServiceTokenKeysUseCase,
        JwtAuthGuard,
        JwtStrategy,
        { provide: APP_GUARD, useClass: CsrfOriginGuard },
        {
          provide: ConfigService,
          useValue: new ConfigService({
            JWT_ACCESS_SECRET: ACCESS_SECRET,
            cors: { origins: [TRUSTED_ORIGIN] },
            serviceToken: {
              signingKeys: JSON.stringify({ k1: createServiceTokenPrivateKey() }),
              activeKeyId: 'k1',
            },
          }),
        },
        {
          provide: ValidateUserUseCase,
          useValue: new ValidateUserUseCase(new PrismaUserRepository(prisma)),
        },
        {
          provide: ManageSessionsUseCase,
          useValue: new ManageSessionsUseCase(new PrismaSessionManagementRepository(prisma)),
        },
        { provide: 'AuthSessionRepositoryPort', useValue: sessions },
        {
          provide: 'PlatformRoleRepositoryPort',
          useValue: new PrismaPlatformRoleRepository(prisma),
        },
        { provide: 'ServiceTokenSignerPort', useClass: Es256ServiceTokenSignerAdapter },
      ],
    }).compile();
    app = module.createNestApplication({ logger: false });
    app.use(cookieParser());
    app.useGlobalFilters(new DomainExceptionFilter());
    await app.listen(0, '127.0.0.1');
    origin = await app.getUrl();
  });
  beforeEach(async () => {
    const user = await database.prisma.user.create({
      data: { email: `${randomUUID()}@example.test` },
    });
    userId = user.id;
    const session = await database.prisma.authSession.create({
      data: {
        userId,
        credentialHash: randomUUID().replaceAll('-', '').padEnd(64, '0'),
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });
    sessionId = session.id;
  });
  afterEach(async () => {
    await database.prisma.user.delete({ where: { id: userId } });
  });
  afterAll(async () => {
    await app?.close();
    await database?.close();
  });

  describe('issuing', () => {
    it('should_issue_a_five_minute_token_for_an_active_session', async () => {
      const response = await requestWithBearer();
      const body = (await response.json()) as ServiceTokenResponseDto;
      const claims = jwt.decode<ServiceTokenClaims>(body.token);

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(claims).toStrictEqual({
        iss: 'dash-stack-auth',
        aud: 'dash-stack-social',
        sub: userId,
        sessionId,
        iat: expect.any(Number),
        exp: claims.iat + 300,
      });
      expect(body).toEqual({
        token: body.token,
        expiresAt: new Date(claims.exp * 1000).toISOString(),
      });
    });

    it('should_reflect_role_assignment_change_and_removal_in_the_next_token', async () => {
      const roleOfNextToken = async () =>
        jwt.decode<ServiceTokenClaims>((await issueToken()).token).platformRole;

      await database.prisma.platformRoleAssignment.create({ data: { userId, role: 'MODERATOR' } });
      expect(await roleOfNextToken()).toBe('MODERATOR');
      await database.prisma.platformRoleAssignment.update({
        where: { userId },
        data: { role: 'SENIOR_MODERATOR' },
      });
      expect(await roleOfNextToken()).toBe('SENIOR_MODERATOR');
      await database.prisma.platformRoleAssignment.delete({ where: { userId } });
      expect(await roleOfNextToken()).toBeUndefined();
    });
  });

  describe('sign-in checks', () => {
    it('should_reject_a_request_without_credentials', async () => {
      expect((await requestToken({})).status).toBe(401);
    });

    it.each([
      ['revoked', { revokedAt: new Date() }],
      ['expired', { expiresAt: new Date(0) }],
    ])('should_reject_a_%s_session', async (_state, data) => {
      await database.prisma.authSession.update({ where: { id: sessionId }, data });

      expect((await requestWithBearer()).status).toBe(401);
    });

    it('should_reject_a_deleted_user', async () => {
      await database.prisma.user.update({
        where: { id: userId },
        data: { deletedAt: new Date() },
      });

      expect((await requestWithBearer()).status).toBe(401);
    });

    it.each([
      ['bearer', (token: string) => ({ authorization: `Bearer ${token}` })],
      ['cookie', (token: string) => ({ cookie: `access_token=${token}` })],
    ])('should_not_accept_a_service_token_as_%s_access_jwt', async (_transport, toHeaders) => {
      const { token } = await issueToken();
      const listSessions = (credential: string) =>
        fetch(`${origin}/auth/sessions`, { headers: toHeaders(credential) });

      expect((await listSessions(accessToken())).status).toBe(200);
      expect((await listSessions(token)).status).toBe(401);
    });
  });

  describe('CSRF', () => {
    it.each([
      ['a trusted Origin', { origin: TRUSTED_ORIGIN }, 200],
      ['a foreign Origin', { origin: 'https://evil.example.test' }, 403],
      ['no Origin', {}, 403],
    ])('should_answer_a_cookie_request_with_%s', async (_caseName, headers, status) => {
      const response = await requestToken({ cookie: `access_token=${accessToken()}`, ...headers });

      expect(response.status).toBe(status);
    });
  });

  describe('throttling', () => {
    it('should_limit_each_user_separately', async () => {
      const statuses: number[] = [];
      for (let index = 0; index <= SERVICE_TOKEN.THROTTLE_LIMIT; index += 1) {
        statuses.push((await requestWithBearer()).status);
      }
      expect(statuses.slice(0, -1).every((status) => status === 200)).toBe(true);
      expect(statuses.at(-1)).toBe(429);

      const limitedUserId = userId;
      const other = await database.prisma.user.create({
        data: {
          email: `${randomUUID()}@example.test`,
          authSessions: {
            create: { credentialHash: 'c'.repeat(64), expiresAt: new Date(Date.now() + 60_000) },
          },
        },
        include: { authSessions: true },
      });
      userId = other.id;
      sessionId = other.authSessions[0].id;
      expect((await requestWithBearer()).status).toBe(200);
      await database.prisma.user.delete({ where: { id: limitedUserId } });
    });
  });

  it('should_serve_the_public_key_set_without_sign_in', async () => {
    const response = await fetch(`${origin}/auth/.well-known/jwks.json`);
    const body = (await response.json()) as JsonWebKeySetResponseDto;

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=300');
    expect(body.keys).toEqual([
      {
        kid: 'k1',
        kty: 'EC',
        crv: 'P-256',
        x: expect.any(String),
        y: expect.any(String),
        alg: 'ES256',
        use: 'sig',
      },
    ]);
  });
});
