import { IssueLearningTestAuthoringTicketUseCase } from './application/use-cases/issue-learning-test-authoring-ticket.use-case';
import { Module } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';
import { AuthModule } from '../auth/auth.module';
import { CreateLearningTestUseCase } from './application/use-cases/create-learning-test.use-case';
import { GetLearningTestDraftUseCase } from './application/use-cases/get-learning-test-draft.use-case';
import { SaveLearningTestDraftUseCase } from './application/use-cases/save-learning-test-draft.use-case';
import { PublishLearningTestUseCase } from './application/use-cases/publish-learning-test.use-case';
import { ChangeLearningTestVisibilityUseCase } from './application/use-cases/change-learning-test-visibility.use-case';
import { IssueLearningTestOpeningTicketUseCase } from './application/use-cases/issue-learning-test-opening-ticket.use-case';
import { OpenLearningTestUseCase } from './application/use-cases/open-learning-test.use-case';
import { PrismaLearningTestCreationRepository } from './infrastructure/persistence/prisma-learning-test-creation.repository';
import { PrismaLearningTestDraftReader } from './infrastructure/persistence/prisma-learning-test-draft.reader';
import { PrismaLearningTestDraftRepository } from './infrastructure/persistence/prisma-learning-test-draft.repository';
import { PrismaLearningTestPublicationRepository } from './infrastructure/persistence/prisma-learning-test-publication.repository';
import { PrismaLearningTestVisibilityRepository } from './infrastructure/persistence/prisma-learning-test-visibility.repository';
import { PrismaLearningTestOpeningRepository } from './infrastructure/persistence/prisma-learning-test-opening.repository';
import { LearningOperationTicketService } from './infrastructure/security/learning-operation-ticket.service';
import { LearningJsonScalar } from './presentation/graphql/learning-json.scalar';
import { LearningTestResolver } from './presentation/graphql/learning-test.resolver';

@Module({
  imports: [AuthModule],
  providers: [
    PrismaLearningTestCreationRepository,
    PrismaLearningTestDraftReader,
    PrismaLearningTestDraftRepository,
    PrismaLearningTestPublicationRepository,
    PrismaLearningTestVisibilityRepository,
    {
      provide: PrismaLearningTestOpeningRepository,
      useFactory: (prisma: PrismaService, tickets: LearningOperationTicketService) =>
        new PrismaLearningTestOpeningRepository(prisma, tickets),
      inject: [PrismaService, LearningOperationTicketService],
    },
    LearningOperationTicketService,
    LearningJsonScalar,
    {
      provide: IssueLearningTestAuthoringTicketUseCase,
      useFactory: (tickets: LearningOperationTicketService) =>
        new IssueLearningTestAuthoringTicketUseCase(tickets),
      inject: [LearningOperationTicketService],
    },
    LearningTestResolver,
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
  ],
  exports: [
    CreateLearningTestUseCase,
    GetLearningTestDraftUseCase,
    SaveLearningTestDraftUseCase,
    PublishLearningTestUseCase,
    ChangeLearningTestVisibilityUseCase,
    IssueLearningTestOpeningTicketUseCase,
    OpenLearningTestUseCase,
  ],
})
export class LearningModule {}
