import { SessionsController } from './presentation/controllers/sessions.controller';
import { ManageSessionsUseCase } from './application/use-cases/manage-sessions.use-case';
import { PrismaSessionManagementRepository } from './infrastructure/persistence/prisma-session-management.repository';
import { LinkedAccountsController } from './presentation/controllers/linked-accounts.controller';
import { LinkOAuthAccountUseCase } from './application/use-cases/commands/link-oauth-account.use-case';
import { ListLinkedAccountsUseCase } from './application/use-cases/queries/list-linked-accounts.use-case';
import { PrismaLinkedAccountsRepository } from './infrastructure/persistence/prisma-linked-accounts.repository';
import { PrismaOAuthSignupTransaction } from './infrastructure/persistence/prisma-oauth-signup-transaction';
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { PrismaService } from 'nestjs-prisma';
import { PostgresThrottlerStorage } from './infrastructure/throttling/postgres-throttler-storage';
import { SecurityConfig } from '../common/configs/config.interface';
import { EmailModule } from '../email/email.module';

// Presentation
import { AuthController } from './presentation/controllers/auth.controller';
import { ServiceTokenController } from './presentation/controllers/service-token.controller';
import { JwtAuthGuard } from './presentation/guards/jwt-auth.guard';
import { JwtStrategy } from './presentation/guards/jwt.strategy';

// Application — Use Cases
import { SignupUseCase } from './application/use-cases/commands/signup.use-case';
import { LoginUseCase } from './application/use-cases/commands/login.use-case';
import { VerifyEmailUseCase } from './application/use-cases/commands/verify-email.use-case';
import { RefreshTokenUseCase } from './application/use-cases/commands/refresh-token.use-case';
import { LogoutUseCase } from './application/use-cases/commands/logout.use-case';
import { LogoutAllUseCase } from './application/use-cases/commands/logout-all.use-case';
import { ForgotPasswordUseCase } from './application/use-cases/commands/forgot-password.use-case';
import { ResetPasswordUseCase } from './application/use-cases/commands/reset-password.use-case';
import { OAuthExchangeUseCase } from './application/use-cases/commands/oauth-exchange.use-case';
import { IssueServiceTokenUseCase } from './application/use-cases/commands/issue-service-token.use-case';
import { GetServiceTokenKeysUseCase } from './application/use-cases/queries/get-service-token-keys.use-case';
import { ValidateUserUseCase } from './application/use-cases/queries/validate-user.use-case';

// Infrastructure — Persistence
import { PrismaUserRepository } from './infrastructure/persistence/prisma-user.repository';
import { PrismaAuthSessionRepository } from './infrastructure/persistence/prisma-auth-session.repository';
import { PrismaVerificationTokenRepository } from './infrastructure/persistence/prisma-verification-token.repository';
import { PrismaAccountRepository } from './infrastructure/persistence/prisma-account.repository';
import { PrismaPasswordResetTransaction } from './infrastructure/persistence/prisma-password-reset-transaction';
import { PrismaEmailVerificationTransaction } from './infrastructure/persistence/prisma-email-verification-transaction';
import { PrismaSignupTransaction } from './infrastructure/persistence/prisma-signup-transaction';
import { PrismaPlatformRoleRepository } from './infrastructure/persistence/prisma-platform-role.repository';
import { AuthCredentialRetentionService } from './infrastructure/maintenance/auth-credential-retention.service';
import { AccountDeletionController } from './presentation/controllers/account-deletion.controller';
import { DeleteAccountUseCase } from './application/use-cases/commands/delete-account.use-case';
import { PrismaAccountDeletionRepository } from './infrastructure/persistence/prisma-account-deletion.repository';

// Infrastructure — Security
import { BcryptPasswordHasherAdapter } from './infrastructure/security/bcrypt-password-hasher.adapter';
import { JwtTokenGeneratorAdapter } from './infrastructure/security/jwt-token-generator.adapter';
import { SessionCredentialAdapter } from './infrastructure/security/session-credential.adapter';
import { Es256ServiceTokenSignerAdapter } from './infrastructure/security/es256-service-token-signer.adapter';
import { OneTimeTokenAdapter } from './infrastructure/security/one-time-token.adapter';

// Infrastructure — Integrations
import { AuthMailerAdapter } from './infrastructure/integrations/auth-mailer.adapter';
import { Auth0ClientAdapter } from './infrastructure/integrations/auth0-client.adapter';
import { GqlJwtAuthGuard } from './presentation/guards/gql-jwt-auth.guard';
import { GqlOptionalJwtAuthGuard } from './presentation/guards/gql-optional-jwt-auth.guard';
import { GqlThrottlerGuard } from './presentation/guards/gql-throttler.guard';

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => ({
        throttlers: [
          { name: 'default', ttl: 60000, limit: 600 },
          { name: 'abuse', ttl: 60000, limit: 1200, getTracker: () => 'all' },
        ],
        storage: new PostgresThrottlerStorage(prisma),
      }),
    }),
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      useFactory: (configService: ConfigService) => {
        const securityConfig = configService.get<SecurityConfig>('security');
        return {
          secret: configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
          signOptions: {
            expiresIn: (securityConfig?.expiresIn ?? '2m') as
              `${number}m` | `${number}s` | `${number}h` | `${number}d`,
          },
        };
      },
      inject: [ConfigService],
    }),
    EmailModule,
  ],
  controllers: [
    AuthController,
    LinkedAccountsController,
    SessionsController,
    AccountDeletionController,
    ServiceTokenController,
  ],
  providers: [
    ManageSessionsUseCase,
    DeleteAccountUseCase,
    PrismaAccountDeletionRepository,
    { provide: 'AccountDeletionPort', useExisting: PrismaAccountDeletionRepository },
    PrismaSessionManagementRepository,
    { provide: 'SessionManagementPort', useExisting: PrismaSessionManagementRepository },
    LinkOAuthAccountUseCase,
    ListLinkedAccountsUseCase,
    PrismaLinkedAccountsRepository,
    { provide: 'LinkedAccountsPort', useExisting: PrismaLinkedAccountsRepository },
    PrismaOAuthSignupTransaction,
    { provide: 'OAuthSignupTransactionPort', useExisting: PrismaOAuthSignupTransaction },
    // Presentation
    JwtStrategy,
    JwtAuthGuard,
    GqlJwtAuthGuard,
    GqlOptionalJwtAuthGuard,
    GqlThrottlerGuard,
    // Use Cases
    SignupUseCase,
    LoginUseCase,
    VerifyEmailUseCase,
    RefreshTokenUseCase,
    LogoutUseCase,
    LogoutAllUseCase,
    ForgotPasswordUseCase,
    ResetPasswordUseCase,
    OAuthExchangeUseCase,
    ValidateUserUseCase,
    IssueServiceTokenUseCase,
    GetServiceTokenKeysUseCase,

    // Infrastructure — Persistence
    PrismaUserRepository,
    { provide: 'UserRepositoryPort', useExisting: PrismaUserRepository },
    PrismaAuthSessionRepository,
    AuthCredentialRetentionService,
    {
      provide: 'AuthSessionRepositoryPort',
      useExisting: PrismaAuthSessionRepository,
    },
    PrismaVerificationTokenRepository,
    {
      provide: 'VerificationTokenRepositoryPort',
      useExisting: PrismaVerificationTokenRepository,
    },
    PrismaAccountRepository,
    { provide: 'AccountRepositoryPort', useExisting: PrismaAccountRepository },
    PrismaPasswordResetTransaction,
    {
      provide: 'PasswordResetTransactionPort',
      useExisting: PrismaPasswordResetTransaction,
    },
    PrismaSignupTransaction,
    { provide: 'SignupTransactionPort', useExisting: PrismaSignupTransaction },
    PrismaEmailVerificationTransaction,
    {
      provide: 'EmailVerificationTransactionPort',
      useExisting: PrismaEmailVerificationTransaction,
    },
    PrismaPlatformRoleRepository,
    { provide: 'PlatformRoleRepositoryPort', useExisting: PrismaPlatformRoleRepository },

    // Infrastructure — Security
    Es256ServiceTokenSignerAdapter,
    { provide: 'ServiceTokenSignerPort', useExisting: Es256ServiceTokenSignerAdapter },
    BcryptPasswordHasherAdapter,
    {
      provide: 'PasswordHasherPort',
      useExisting: BcryptPasswordHasherAdapter,
    },
    JwtTokenGeneratorAdapter,
    {
      provide: 'TokenGeneratorPort',
      useExisting: JwtTokenGeneratorAdapter,
    },
    SessionCredentialAdapter,
    {
      provide: 'SessionCredentialPort',
      useExisting: SessionCredentialAdapter,
    },
    OneTimeTokenAdapter,
    {
      provide: 'OneTimeTokenPort',
      useExisting: OneTimeTokenAdapter,
    },

    // Infrastructure — Integrations
    AuthMailerAdapter,
    { provide: 'AuthMailerPort', useExisting: AuthMailerAdapter },
    Auth0ClientAdapter,
    { provide: 'Auth0ClientPort', useExisting: Auth0ClientAdapter },
  ],
  exports: [
    AuthCredentialRetentionService,
    JwtAuthGuard,
    ValidateUserUseCase,
    PrismaUserRepository,
    'UserRepositoryPort',
    GqlJwtAuthGuard,
    GqlOptionalJwtAuthGuard,
    GqlThrottlerGuard,
  ],
})
export class AuthModule {}
