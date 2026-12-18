import { LEARNING_MEDIA_TOKENS } from '../../../application/ports/media/learning-media-tokens';
import { ThrottlerModule } from '@nestjs/throttler';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaService } from 'nestjs-prisma';
import { AuthModule } from '../../../../auth/auth.module';
import { LearningModule } from '../../../learning.module';
import { OpenLearningTestUseCase } from '../../../application/use-cases/player/open-learning-test.use-case';
import { STORAGE_PROVIDER } from '../../../../storage/interfaces/storage.interface';
import { LearningMediaCleanupService } from '../../../infrastructure/maintenance/learning-media-cleanup.service';
import { PrismaLearningMediaCleanupRepository } from '../../../infrastructure/persistence/media/prisma-learning-media-cleanup.repository';
import { LearningMediaStorageAdapter } from '../../../infrastructure/media/learning-media-storage.adapter';
import { CopyLearningTestToTopicUseCase } from '../../../application/use-cases/authoring/copy-learning-test-to-topic.use-case';
import { PrismaLearningTopicExerciseCopyRepository } from '../../../infrastructure/persistence/authoring/prisma-learning-topic-exercise-copy.repository';
import { OpenLearningTopicUseCase } from '../../../application/use-cases/player/open-learning-topic.use-case';
import { IssueLearningTopicOpeningTicketUseCase } from '../../../application/use-cases/player/issue-learning-topic-opening-ticket.use-case';
import { ManageLearningPlatformRoleUseCase } from '../../../application/use-cases/platform-administration/manage-learning-platform-role.use-case';
import { GetMyLearningPlatformRoleUseCase } from '../../../application/use-cases/platform-administration/get-my-learning-platform-role.use-case';
import { PrismaLearningPlatformRoleManagementRepository } from '../../../infrastructure/persistence/platform-administration/prisma-learning-platform-role-management.repository';
import { LearningExpiredModerationEvidenceCleanupService } from '../../../infrastructure/maintenance/learning-expired-moderation-evidence-cleanup.service';
import { LearningExpiredVersionMediaUseCleanupService } from '../../../infrastructure/maintenance/learning-expired-version-media-use-cleanup.service';

@Global()
@Module({
  providers: [
    { provide: PrismaService, useValue: {} },
    { provide: ConfigService, useValue: new ConfigService() },
    {
      provide: STORAGE_PROVIDER,
      useValue: {
        upload: jest.fn(),
        delete: jest.fn(),
        read: jest.fn(),
        getPublicUrl: jest.fn(),
      },
    },
  ],
  exports: [PrismaService, ConfigService, STORAGE_PROVIDER],
})
class TestInfrastructureModule {}

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 10 }])],
  exports: [ThrottlerModule],
})
class TestAuthModule {}

describe('LearningModule', () => {
  it('should_resolve_real_learning_providers_when_infrastructure_is_supplied', async () => {
    const module = await Test.createTestingModule({
      imports: [TestInfrastructureModule, LearningModule],
    })
      .overrideModule(AuthModule)
      .useModule(TestAuthModule)
      .compile();
    try {
      expect(module.get(OpenLearningTestUseCase)).toBeInstanceOf(OpenLearningTestUseCase);
      expect(module.get(OpenLearningTopicUseCase)).toBeInstanceOf(OpenLearningTopicUseCase);
      expect(module.get(IssueLearningTopicOpeningTicketUseCase)).toBeInstanceOf(
        IssueLearningTopicOpeningTicketUseCase,
      );
      expect(module.get(LearningMediaCleanupService)).toBeInstanceOf(LearningMediaCleanupService);
      expect(module.get(CopyLearningTestToTopicUseCase)).toBeInstanceOf(
        CopyLearningTestToTopicUseCase,
      );
      expect(module.get(PrismaLearningTopicExerciseCopyRepository)).toBeInstanceOf(
        PrismaLearningTopicExerciseCopyRepository,
      );
      expect(module.get(ManageLearningPlatformRoleUseCase)).toBeInstanceOf(
        ManageLearningPlatformRoleUseCase,
      );
      expect(module.get(GetMyLearningPlatformRoleUseCase)).toBeInstanceOf(
        GetMyLearningPlatformRoleUseCase,
      );
      expect(module.get(LearningExpiredModerationEvidenceCleanupService)).toBeInstanceOf(
        LearningExpiredModerationEvidenceCleanupService,
      );
      expect(module.get(LearningExpiredVersionMediaUseCleanupService)).toBeInstanceOf(
        LearningExpiredVersionMediaUseCleanupService,
      );
      expect(module.get(PrismaLearningPlatformRoleManagementRepository)).toBeInstanceOf(
        PrismaLearningPlatformRoleManagementRepository,
      );
      expect(module.get(LEARNING_MEDIA_TOKENS.CLEANUP_REPOSITORY)).toBeInstanceOf(
        PrismaLearningMediaCleanupRepository,
      );
      expect(module.get(LEARNING_MEDIA_TOKENS.STORAGE)).toBeInstanceOf(LearningMediaStorageAdapter);
    } finally {
      await module.close();
    }
  });
});
