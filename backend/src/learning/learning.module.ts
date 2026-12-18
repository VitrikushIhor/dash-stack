import { LEARNING_MEDIA_TOKENS } from './application/ports/media/learning-media-tokens';
import { IssueLearningAuthoringTicketUseCase } from './application/use-cases/authoring/issue-learning-authoring-ticket.use-case';
import { Module } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';
import { AuthModule } from '../auth/auth.module';
import { CreateLearningTestUseCase } from './application/use-cases/authoring/create-learning-test.use-case';
import { GetLearningTestDraftUseCase } from './application/use-cases/authoring/get-learning-test-draft.use-case';
import { SaveLearningTestDraftUseCase } from './application/use-cases/authoring/save-learning-test-draft.use-case';
import { PublishLearningTestUseCase } from './application/use-cases/authoring/publish-learning-test.use-case';
import { ChangeLearningTestVisibilityUseCase } from './application/use-cases/authoring/change-learning-test-visibility.use-case';
import { IssueLearningTestOpeningTicketUseCase } from './application/use-cases/player/issue-learning-test-opening-ticket.use-case';
import { OpenLearningTestUseCase } from './application/use-cases/player/open-learning-test.use-case';
import { IssueLearningTestSubmissionTicketUseCase } from './application/use-cases/player/issue-learning-test-submission-ticket.use-case';
import { SubmitLearningTestUseCase } from './application/use-cases/player/submit-learning-test.use-case';
import { PrismaLearningTestSubmissionRepository } from './infrastructure/persistence/player/prisma-learning-test-submission.repository';
import { PrismaLearningTestResultReader } from './infrastructure/persistence/player/prisma-learning-test-result.reader';
import { GetLearningTestResultUseCase } from './application/use-cases/player/get-learning-test-result.use-case';
import { PrismaLearningTestCreationRepository } from './infrastructure/persistence/authoring/prisma-learning-test-creation.repository';
import { PrismaLearningTestDraftReader } from './infrastructure/persistence/authoring/prisma-learning-test-draft.reader';
import { PrismaLearningTestDraftRepository } from './infrastructure/persistence/authoring/prisma-learning-test-draft.repository';
import { PrismaLearningTestPublicationRepository } from './infrastructure/persistence/authoring/prisma-learning-test-publication.repository';
import { PrismaLearningTestVisibilityRepository } from './infrastructure/persistence/authoring/prisma-learning-test-visibility.repository';
import { PrismaLearningTestOpeningRepository } from './infrastructure/persistence/player/prisma-learning-test-opening.repository';
import { LearningOperationTicketService } from './infrastructure/security/learning-operation-ticket.service';
import { LearningJsonScalar } from './presentation/graphql/learning-json.scalar';
import { LearningTestResolver } from './presentation/graphql/learning-test.resolver';
import { LearningAttemptRetentionService } from './infrastructure/maintenance/learning-attempt-retention.service';
import { LearningExpiredReceiptCleanupService } from './infrastructure/maintenance/learning-expired-receipt-cleanup.service';
import { LearningExpiredAttemptCleanupService } from './infrastructure/maintenance/learning-expired-attempt-cleanup.service';
import { LearningExpiredOpeningCleanupService } from './infrastructure/maintenance/learning-expired-opening-cleanup.service';
import { LearningTopicResolver } from './presentation/graphql/learning-topic.resolver';
import { PrismaLearningTopicCreationRepository } from './infrastructure/persistence/authoring/prisma-learning-topic-creation.repository';
import { PrismaLearningTopicDraftReader } from './infrastructure/persistence/authoring/prisma-learning-topic-draft.reader';
import { PrismaLearningTopicDraftRepository } from './infrastructure/persistence/authoring/prisma-learning-topic-draft.repository';
import { CreateLearningTopicUseCase } from './application/use-cases/authoring/create-learning-topic.use-case';
import { GetLearningTopicDraftUseCase } from './application/use-cases/authoring/get-learning-topic-draft.use-case';
import { SaveLearningTopicDraftUseCase } from './application/use-cases/authoring/save-learning-topic-draft.use-case';
import { LearningMediaController } from './presentation/http/learning-media.controller';
import { PrismaLearningMediaRepository } from './infrastructure/persistence/media/prisma-learning-media.repository';
import { LearningMediaStorageAdapter } from './infrastructure/media/learning-media-storage.adapter';
import { SharpLearningImageProcessor } from './infrastructure/media/sharp-learning-image-processor';
import { UploadLearningMediaUseCase } from './application/use-cases/media/upload-learning-media.use-case';
import { GetLearningMediaUseCase } from './application/use-cases/media/get-learning-media.use-case';
import { GetLearningMediaForModerationUseCase } from './application/use-cases/content-moderation/get-learning-media-for-moderation.use-case';
import { PrismaLearningMediaCleanupRepository } from './infrastructure/persistence/media/prisma-learning-media-cleanup.repository';
import { LearningMediaCleanupService } from './infrastructure/maintenance/learning-media-cleanup.service';
import { PrismaLearningTopicExerciseCopyRepository } from './infrastructure/persistence/authoring/prisma-learning-topic-exercise-copy.repository';
import { CopyLearningTestToTopicUseCase } from './application/use-cases/authoring/copy-learning-test-to-topic.use-case';
import { CopyPublishedTopicExerciseToTopicUseCase } from './application/use-cases/authoring/copy-published-topic-exercise-to-topic.use-case';
import { PrismaLearningTopicPublicationRepository } from './infrastructure/persistence/authoring/prisma-learning-topic-publication.repository';
import { PublishLearningTopicUseCase } from './application/use-cases/authoring/publish-learning-topic.use-case';
import { PrismaLearningTopicExerciseRemovalRepository } from './infrastructure/persistence/authoring/prisma-learning-topic-exercise-removal.repository';
import { RemoveLearningTopicExerciseUseCase } from './application/use-cases/authoring/remove-learning-topic-exercise.use-case';
import { RestoreLearningTopicExerciseUseCase } from './application/use-cases/authoring/restore-learning-topic-exercise.use-case';
import { DeleteLearningTopicUseCase } from './application/use-cases/authoring/delete-learning-topic.use-case';
import { PrismaLearningTopicDeletionRepository } from './infrastructure/persistence/authoring/prisma-learning-topic-deletion.repository';
import { PrismaLearningTestCopySourceReader } from './infrastructure/persistence/catalog/prisma-learning-test-copy-source.reader';
import { SearchLearningTestCopySourcesUseCase } from './application/use-cases/catalog/search-learning-test-copy-sources.use-case';
import { PrismaLearningTopicVisibilityRepository } from './infrastructure/persistence/authoring/prisma-learning-topic-visibility.repository';
import { ChangeLearningTopicVisibilityUseCase } from './application/use-cases/authoring/change-learning-topic-visibility.use-case';
import { PrismaLearningTopicOpeningRepository } from './infrastructure/persistence/player/prisma-learning-topic-opening.repository';
import { IssueLearningTopicOpeningTicketUseCase } from './application/use-cases/player/issue-learning-topic-opening-ticket.use-case';
import { OpenLearningTopicUseCase } from './application/use-cases/player/open-learning-topic.use-case';
import { IssueLearningTopicExerciseOpeningTicketUseCase } from './application/use-cases/player/issue-learning-topic-exercise-opening-ticket.use-case';
import { PrismaLearningTopicCatalogReader } from './infrastructure/persistence/catalog/prisma-learning-topic-catalog.reader';
import { SearchLearningTopicCatalogUseCase } from './application/use-cases/catalog/search-learning-topic-catalog.use-case';
import { PrismaLearningTestCatalogReader } from './infrastructure/persistence/catalog/prisma-learning-test-catalog.reader';
import { SearchLearningTestCatalogUseCase } from './application/use-cases/catalog/search-learning-test-catalog.use-case';
import { PrismaLearningOwnedTestLibraryReader } from './infrastructure/persistence/catalog/prisma-learning-owned-test-library.reader';
import { SearchLearningOwnedTestLibraryUseCase } from './application/use-cases/catalog/search-learning-owned-test-library.use-case';
import { LearningTopicMediaController } from './presentation/http/learning-topic-media.controller';
import { GetLearningTopicMediaUseCase } from './application/use-cases/media/get-learning-topic-media.use-case';
import { LearningPlatformRoleResolver } from './presentation/graphql/platform-administration/learning-platform-role.resolver';
import { PrismaLearningPlatformRoleManagementRepository } from './infrastructure/persistence/platform-administration/prisma-learning-platform-role-management.repository';
import { ManageLearningPlatformRoleUseCase } from './application/use-cases/platform-administration/manage-learning-platform-role.use-case';
import { GetMyLearningPlatformRoleUseCase } from './application/use-cases/platform-administration/get-my-learning-platform-role.use-case';
import { ReviewLearningTestUseCase } from './application/use-cases/content-moderation/review-learning-test.use-case';
import { PrismaLearningTestModerationReader } from './infrastructure/persistence/content-moderation/prisma-learning-test-moderation.reader';
import { LearningTestModerationResolver } from './presentation/graphql/content-moderation/learning-test-moderation.resolver';
import { ReviewLearningTopicUseCase } from './application/use-cases/content-moderation/review-learning-topic.use-case';
import { PrismaLearningTopicModerationReader } from './infrastructure/persistence/content-moderation/prisma-learning-topic-moderation.reader';
import { LearningTopicModerationResolver } from './presentation/graphql/content-moderation/learning-topic-moderation.resolver';
import { PreviewLearningTestLineageBlockImpactUseCase } from './application/use-cases/content-moderation/preview-learning-test-lineage-block-impact.use-case';
import { PrismaLearningTestLineageImpactPreviewReader } from './infrastructure/persistence/content-moderation/prisma-learning-test-lineage-impact-preview.reader';
import { LearningTestLineageModerationResolver } from './presentation/graphql/content-moderation/learning-test-lineage-moderation.resolver';
import { BlockLearningTestLineageUseCase } from './application/use-cases/content-moderation/block-learning-test-lineage.use-case';
import { PrismaLearningTestLineageBlocker } from './infrastructure/persistence/content-moderation/prisma-learning-test-lineage-blocker.repository';
import { ResolveLearningModerationCaseUseCase } from './application/use-cases/content-moderation/resolve-learning-moderation-case.use-case';
import { PrismaLearningModerationCaseResolverRepository } from './infrastructure/persistence/content-moderation/prisma-learning-moderation-case-resolver.repository';
import { PurgeLearningContentUseCase } from './application/use-cases/content-moderation/purge-learning-content.use-case';
import { PrismaLearningContentPurgeRepository } from './infrastructure/persistence/content-moderation/prisma-learning-content-purge.repository';
import { PrismaLearningBlockedTestDeletionRepository } from './infrastructure/persistence/authoring/prisma-learning-blocked-test-deletion.repository';
import { DeleteBlockedLearningTestUseCase } from './application/use-cases/authoring/delete-blocked-learning-test.use-case';
import { PrismaLearningOwnedTopicLibraryReader } from './infrastructure/persistence/catalog/prisma-learning-owned-topic-library.reader';
import { SearchLearningOwnedTopicLibraryUseCase } from './application/use-cases/catalog/search-learning-owned-topic-library.use-case';
import { LearningExpiredModerationEvidenceCleanupService } from './infrastructure/maintenance/learning-expired-moderation-evidence-cleanup.service';
import { LearningExpiredVersionMediaUseCleanupService } from './infrastructure/maintenance/learning-expired-version-media-use-cleanup.service';
import { LearningMaintenanceScheduler } from './infrastructure/maintenance/learning-maintenance.scheduler';

@Module({
  imports: [AuthModule],
  controllers: [LearningMediaController, LearningTopicMediaController],
  providers: [
    PrismaLearningTestCreationRepository,
    {
      provide: PrismaLearningPlatformRoleManagementRepository,
      useFactory: (prisma: PrismaService) =>
        new PrismaLearningPlatformRoleManagementRepository(prisma),
      inject: [PrismaService],
    },
    PrismaLearningTopicCreationRepository,
    PrismaLearningTopicDraftReader,
    PrismaLearningTopicDraftRepository,
    PrismaLearningTopicExerciseCopyRepository,
    PrismaLearningTopicPublicationRepository,
    PrismaLearningTopicExerciseRemovalRepository,
    PrismaLearningTopicVisibilityRepository,
    PrismaLearningTopicOpeningRepository,
    PrismaLearningTopicCatalogReader,
    PrismaLearningTestCatalogReader,
    PrismaLearningOwnedTestLibraryReader,
    PrismaLearningTopicDeletionRepository,
    PrismaLearningBlockedTestDeletionRepository,
    PrismaLearningTestCopySourceReader,
    PrismaLearningOwnedTopicLibraryReader,
    PrismaLearningMediaRepository,
    PrismaLearningMediaCleanupRepository,
    LearningMediaStorageAdapter,
    LearningMediaCleanupService,
    SharpLearningImageProcessor,
    {
      provide: LEARNING_MEDIA_TOKENS.CLEANUP_REPOSITORY,
      useExisting: PrismaLearningMediaCleanupRepository,
    },
    {
      provide: LEARNING_MEDIA_TOKENS.STORAGE,
      useExisting: LearningMediaStorageAdapter,
    },
    PrismaLearningTestDraftReader,
    PrismaLearningTestDraftRepository,
    PrismaLearningTestPublicationRepository,
    PrismaLearningTestVisibilityRepository,
    LearningAttemptRetentionService,
    LearningExpiredReceiptCleanupService,
    LearningExpiredAttemptCleanupService,
    LearningExpiredOpeningCleanupService,
    LearningExpiredModerationEvidenceCleanupService,
    LearningExpiredVersionMediaUseCleanupService,
    LearningMaintenanceScheduler,
    {
      provide: PrismaLearningTestSubmissionRepository,
      useFactory: (prisma: PrismaService, tickets: LearningOperationTicketService) =>
        new PrismaLearningTestSubmissionRepository(prisma, tickets),
      inject: [PrismaService, LearningOperationTicketService],
    },
    {
      provide: PrismaLearningTestResultReader,
      useFactory: (prisma: PrismaService, tickets: LearningOperationTicketService) =>
        new PrismaLearningTestResultReader(prisma, tickets),
      inject: [PrismaService, LearningOperationTicketService],
    },
    {
      provide: PrismaLearningTestOpeningRepository,
      useFactory: (prisma: PrismaService, tickets: LearningOperationTicketService) =>
        new PrismaLearningTestOpeningRepository(prisma, tickets),
      inject: [PrismaService, LearningOperationTicketService],
    },
    LearningOperationTicketService,
    LearningJsonScalar,
    {
      provide: IssueLearningAuthoringTicketUseCase,
      useFactory: (tickets: LearningOperationTicketService) =>
        new IssueLearningAuthoringTicketUseCase(tickets),
      inject: [LearningOperationTicketService],
    },
    LearningTestResolver,
    LearningTopicResolver,
    LearningPlatformRoleResolver,
    LearningTestModerationResolver,
    LearningTopicModerationResolver,
    LearningTestLineageModerationResolver,
    {
      provide: PrismaLearningModerationCaseResolverRepository,
      useFactory: (prisma: PrismaService) =>
        new PrismaLearningModerationCaseResolverRepository(prisma),
      inject: [PrismaService],
    },
    {
      provide: ResolveLearningModerationCaseUseCase,
      useFactory: (resolver: PrismaLearningModerationCaseResolverRepository) =>
        new ResolveLearningModerationCaseUseCase(resolver),
      inject: [PrismaLearningModerationCaseResolverRepository],
    },
    {
      provide: PurgeLearningContentUseCase,
      useFactory: (prisma: PrismaService) =>
        new PurgeLearningContentUseCase(new PrismaLearningContentPurgeRepository(prisma)),
      inject: [PrismaService],
    },
    {
      provide: DeleteBlockedLearningTestUseCase,
      useFactory: (repository: PrismaLearningBlockedTestDeletionRepository) =>
        new DeleteBlockedLearningTestUseCase(repository),
      inject: [PrismaLearningBlockedTestDeletionRepository],
    },
    {
      provide: PrismaLearningTestLineageBlocker,
      useFactory: (prisma: PrismaService) => new PrismaLearningTestLineageBlocker(prisma),
      inject: [PrismaService],
    },
    {
      provide: BlockLearningTestLineageUseCase,
      useFactory: (blocker: PrismaLearningTestLineageBlocker) =>
        new BlockLearningTestLineageUseCase(blocker),
      inject: [PrismaLearningTestLineageBlocker],
    },
    {
      provide: PrismaLearningTestModerationReader,
      useFactory: (prisma: PrismaService) => new PrismaLearningTestModerationReader(prisma),
      inject: [PrismaService],
    },
    {
      provide: ReviewLearningTestUseCase,
      useFactory: (reader: PrismaLearningTestModerationReader) =>
        new ReviewLearningTestUseCase(reader),
      inject: [PrismaLearningTestModerationReader],
    },
    {
      provide: PrismaLearningTopicModerationReader,
      useFactory: (prisma: PrismaService) => new PrismaLearningTopicModerationReader(prisma),
      inject: [PrismaService],
    },
    {
      provide: ReviewLearningTopicUseCase,
      useFactory: (reader: PrismaLearningTopicModerationReader) =>
        new ReviewLearningTopicUseCase(reader),
      inject: [PrismaLearningTopicModerationReader],
    },
    {
      provide: PrismaLearningTestLineageImpactPreviewReader,
      useFactory: (prisma: PrismaService) =>
        new PrismaLearningTestLineageImpactPreviewReader(prisma),
      inject: [PrismaService],
    },
    {
      provide: PreviewLearningTestLineageBlockImpactUseCase,
      useFactory: (reader: PrismaLearningTestLineageImpactPreviewReader) =>
        new PreviewLearningTestLineageBlockImpactUseCase(reader),
      inject: [PrismaLearningTestLineageImpactPreviewReader],
    },
    {
      provide: ManageLearningPlatformRoleUseCase,
      useFactory: (repository: PrismaLearningPlatformRoleManagementRepository) =>
        new ManageLearningPlatformRoleUseCase(repository),
      inject: [PrismaLearningPlatformRoleManagementRepository],
    },
    {
      provide: GetMyLearningPlatformRoleUseCase,
      useFactory: (repository: PrismaLearningPlatformRoleManagementRepository) =>
        new GetMyLearningPlatformRoleUseCase(repository),
      inject: [PrismaLearningPlatformRoleManagementRepository],
    },
    {
      provide: UploadLearningMediaUseCase,
      useFactory: (
        repository: PrismaLearningMediaRepository,
        storage: LearningMediaStorageAdapter,
        processor: SharpLearningImageProcessor,
      ) => new UploadLearningMediaUseCase(repository, storage, processor),
      inject: [
        PrismaLearningMediaRepository,
        LearningMediaStorageAdapter,
        SharpLearningImageProcessor,
      ],
    },
    {
      provide: GetLearningMediaUseCase,
      useFactory: (
        repository: PrismaLearningMediaRepository,
        storage: LearningMediaStorageAdapter,
      ) => new GetLearningMediaUseCase(repository, storage),
      inject: [PrismaLearningMediaRepository, LearningMediaStorageAdapter],
    },
    {
      provide: GetLearningMediaForModerationUseCase,
      useFactory: (
        repository: PrismaLearningMediaRepository,
        storage: LearningMediaStorageAdapter,
        reviewTopic: ReviewLearningTopicUseCase,
      ) => new GetLearningMediaForModerationUseCase(repository, storage, reviewTopic),
      inject: [
        PrismaLearningMediaRepository,
        LearningMediaStorageAdapter,
        ReviewLearningTopicUseCase,
      ],
    },
    {
      provide: GetLearningTopicMediaUseCase,
      useFactory: (
        tickets: LearningOperationTicketService,
        repository: PrismaLearningMediaRepository,
        storage: LearningMediaStorageAdapter,
      ) => new GetLearningTopicMediaUseCase(tickets, repository, storage),
      inject: [
        LearningOperationTicketService,
        PrismaLearningMediaRepository,
        LearningMediaStorageAdapter,
      ],
    },
    {
      provide: CreateLearningTopicUseCase,
      useFactory: (repository: PrismaLearningTopicCreationRepository) =>
        new CreateLearningTopicUseCase(repository),
      inject: [PrismaLearningTopicCreationRepository],
    },
    {
      provide: GetLearningTopicDraftUseCase,
      useFactory: (reader: PrismaLearningTopicDraftReader) =>
        new GetLearningTopicDraftUseCase(reader),
      inject: [PrismaLearningTopicDraftReader],
    },
    {
      provide: SaveLearningTopicDraftUseCase,
      useFactory: (repository: PrismaLearningTopicDraftRepository) =>
        new SaveLearningTopicDraftUseCase(repository),
      inject: [PrismaLearningTopicDraftRepository],
    },
    {
      provide: CopyLearningTestToTopicUseCase,
      useFactory: (repository: PrismaLearningTopicExerciseCopyRepository) =>
        new CopyLearningTestToTopicUseCase(repository),
      inject: [PrismaLearningTopicExerciseCopyRepository],
    },
    {
      provide: CopyPublishedTopicExerciseToTopicUseCase,
      useFactory: (repository: PrismaLearningTopicExerciseCopyRepository) =>
        new CopyPublishedTopicExerciseToTopicUseCase(repository),
      inject: [PrismaLearningTopicExerciseCopyRepository],
    },
    {
      provide: PublishLearningTopicUseCase,
      useFactory: (
        repository: PrismaLearningTopicPublicationRepository,
        tickets: LearningOperationTicketService,
      ) => new PublishLearningTopicUseCase(repository, tickets),
      inject: [PrismaLearningTopicPublicationRepository, LearningOperationTicketService],
    },
    {
      provide: RemoveLearningTopicExerciseUseCase,
      useFactory: (repository: PrismaLearningTopicExerciseRemovalRepository) =>
        new RemoveLearningTopicExerciseUseCase(repository),
      inject: [PrismaLearningTopicExerciseRemovalRepository],
    },
    {
      provide: ChangeLearningTopicVisibilityUseCase,
      useFactory: (
        repository: PrismaLearningTopicVisibilityRepository,
        tickets: LearningOperationTicketService,
      ) => new ChangeLearningTopicVisibilityUseCase(repository, tickets),
      inject: [PrismaLearningTopicVisibilityRepository, LearningOperationTicketService],
    },
    {
      provide: IssueLearningTopicOpeningTicketUseCase,
      useFactory: (tickets: LearningOperationTicketService) =>
        new IssueLearningTopicOpeningTicketUseCase(tickets),
      inject: [LearningOperationTicketService],
    },
    {
      provide: OpenLearningTopicUseCase,
      useFactory: (
        tickets: LearningOperationTicketService,
        repository: PrismaLearningTopicOpeningRepository,
      ) => new OpenLearningTopicUseCase(tickets, repository),
      inject: [LearningOperationTicketService, PrismaLearningTopicOpeningRepository],
    },
    {
      provide: IssueLearningTopicExerciseOpeningTicketUseCase,
      useFactory: (tickets: LearningOperationTicketService) =>
        new IssueLearningTopicExerciseOpeningTicketUseCase(tickets),
      inject: [LearningOperationTicketService],
    },
    {
      provide: RestoreLearningTopicExerciseUseCase,
      useFactory: (repository: PrismaLearningTopicExerciseRemovalRepository) =>
        new RestoreLearningTopicExerciseUseCase(repository),
      inject: [PrismaLearningTopicExerciseRemovalRepository],
    },
    {
      provide: DeleteLearningTopicUseCase,
      useFactory: (repository: PrismaLearningTopicDeletionRepository) =>
        new DeleteLearningTopicUseCase(repository),
      inject: [PrismaLearningTopicDeletionRepository],
    },
    {
      provide: SearchLearningTestCopySourcesUseCase,
      useFactory: (reader: PrismaLearningTestCopySourceReader) =>
        new SearchLearningTestCopySourcesUseCase(reader),
      inject: [PrismaLearningTestCopySourceReader],
    },
    {
      provide: SearchLearningTopicCatalogUseCase,
      useFactory: (reader: PrismaLearningTopicCatalogReader) =>
        new SearchLearningTopicCatalogUseCase(reader),
      inject: [PrismaLearningTopicCatalogReader],
    },
    {
      provide: SearchLearningTestCatalogUseCase,
      useFactory: (reader: PrismaLearningTestCatalogReader) =>
        new SearchLearningTestCatalogUseCase(reader),
      inject: [PrismaLearningTestCatalogReader],
    },
    {
      provide: SearchLearningOwnedTestLibraryUseCase,
      useFactory: (reader: PrismaLearningOwnedTestLibraryReader) =>
        new SearchLearningOwnedTestLibraryUseCase(reader),
      inject: [PrismaLearningOwnedTestLibraryReader],
    },
    {
      provide: SearchLearningOwnedTopicLibraryUseCase,
      useFactory: (reader: PrismaLearningOwnedTopicLibraryReader) =>
        new SearchLearningOwnedTopicLibraryUseCase(reader),
      inject: [PrismaLearningOwnedTopicLibraryReader],
    },
    {
      provide: CreateLearningTestUseCase,
      useFactory: (repository: PrismaLearningTestCreationRepository) =>
        new CreateLearningTestUseCase(repository),
      inject: [PrismaLearningTestCreationRepository],
    },
    {
      provide: GetLearningTestDraftUseCase,
      useFactory: (reader: PrismaLearningTestDraftReader) =>
        new GetLearningTestDraftUseCase(reader),
      inject: [PrismaLearningTestDraftReader],
    },
    {
      provide: SaveLearningTestDraftUseCase,
      useFactory: (repository: PrismaLearningTestDraftRepository) =>
        new SaveLearningTestDraftUseCase(repository),
      inject: [PrismaLearningTestDraftRepository],
    },
    {
      provide: PublishLearningTestUseCase,
      useFactory: (
        repository: PrismaLearningTestPublicationRepository,
        tickets: LearningOperationTicketService,
      ) => new PublishLearningTestUseCase(repository, tickets),
      inject: [PrismaLearningTestPublicationRepository, LearningOperationTicketService],
    },
    {
      provide: ChangeLearningTestVisibilityUseCase,
      useFactory: (
        repository: PrismaLearningTestVisibilityRepository,
        tickets: LearningOperationTicketService,
      ) => new ChangeLearningTestVisibilityUseCase(repository, tickets),
      inject: [PrismaLearningTestVisibilityRepository, LearningOperationTicketService],
    },
    {
      provide: IssueLearningTestOpeningTicketUseCase,
      useFactory: (ticketPort: LearningOperationTicketService) =>
        new IssueLearningTestOpeningTicketUseCase(ticketPort),
      inject: [LearningOperationTicketService],
    },
    {
      provide: OpenLearningTestUseCase,
      useFactory: (
        ticketPort: LearningOperationTicketService,
        repository: PrismaLearningTestOpeningRepository,
      ) => new OpenLearningTestUseCase(ticketPort, repository),
      inject: [LearningOperationTicketService, PrismaLearningTestOpeningRepository],
    },
    {
      provide: IssueLearningTestSubmissionTicketUseCase,
      useFactory: (tickets: LearningOperationTicketService) =>
        new IssueLearningTestSubmissionTicketUseCase(tickets),
      inject: [LearningOperationTicketService],
    },
    {
      provide: SubmitLearningTestUseCase,
      useFactory: (
        tickets: LearningOperationTicketService,
        repository: PrismaLearningTestSubmissionRepository,
      ) => new SubmitLearningTestUseCase(tickets, repository),
      inject: [LearningOperationTicketService, PrismaLearningTestSubmissionRepository],
    },
    {
      provide: GetLearningTestResultUseCase,
      useFactory: (reader: PrismaLearningTestResultReader) =>
        new GetLearningTestResultUseCase(reader),
      inject: [PrismaLearningTestResultReader],
    },
  ],
  exports: [
    CreateLearningTestUseCase,
    GetLearningTestDraftUseCase,
    SaveLearningTestDraftUseCase,
    PublishLearningTestUseCase,
    ChangeLearningTestVisibilityUseCase,
    IssueLearningTestOpeningTicketUseCase,
    OpenLearningTestUseCase,
    IssueLearningTestSubmissionTicketUseCase,
    SubmitLearningTestUseCase,
    GetLearningTestResultUseCase,
    LearningAttemptRetentionService,
    DeleteBlockedLearningTestUseCase,
    CreateLearningTopicUseCase,
    GetLearningTopicDraftUseCase,
    SaveLearningTopicDraftUseCase,
    ChangeLearningTopicVisibilityUseCase,
    IssueLearningTopicOpeningTicketUseCase,
    OpenLearningTopicUseCase,
  ],
})
export class LearningModule {}
