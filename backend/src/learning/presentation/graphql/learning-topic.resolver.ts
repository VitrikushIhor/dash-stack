import { Args, Context, ID, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import type { AuthenticatedLearningGraphqlContext } from './learning-graphql-context';
import { GqlJwtAuthGuard } from '../../../auth/presentation/guards/gql-jwt-auth.guard';
import { GqlThrottlerGuard } from '../../../auth/presentation/guards/gql-throttler.guard';
import { getLearningRequestTracker } from '../../../common/throttling/learning-request-tracker';
import { Throttle } from '@nestjs/throttler';
import { CreateLearningTopicUseCase } from '../../application/use-cases/create-learning-topic.use-case';
import { GetLearningTopicDraftUseCase } from '../../application/use-cases/get-learning-topic-draft.use-case';
import { SaveLearningTopicDraftUseCase } from '../../application/use-cases/save-learning-topic-draft.use-case';
import { LearningJsonScalar } from './learning-json.scalar';
import {
  CreatedLearningTopicGraphqlDto,
  LearningTopicDraftGraphqlDto,
  SavedLearningTopicDraftGraphqlDto,
  CopiedLearningTestToTopicGraphqlDto,
  LearningTestCopySnapshotGraphqlEnum,
  LearningTopicAuthoringTicketGraphqlDto,
  PublishedLearningTopicGraphqlDto,
  RemovedLearningTopicExerciseGraphqlDto,
  RestoredLearningTopicExerciseGraphqlDto,
  DeletedLearningTopicGraphqlDto,
} from './learning-topic.graphql.dto';
import { CopyLearningTestToTopicUseCase } from '../../application/use-cases/copy-learning-test-to-topic.use-case';
import type { LearningTestCopySnapshot } from '../../domain/enums/learning-test-copy-snapshot';
import { IssueLearningAuthoringTicketUseCase } from '../../application/use-cases/issue-learning-authoring-ticket.use-case';
import { PublishLearningTopicUseCase } from '../../application/use-cases/publish-learning-topic.use-case';
import { RemoveLearningTopicExerciseUseCase } from '../../application/use-cases/remove-learning-topic-exercise.use-case';
import { RestoreLearningTopicExerciseUseCase } from '../../application/use-cases/restore-learning-topic-exercise.use-case';
import { DeleteLearningTopicUseCase } from '../../application/use-cases/delete-learning-topic.use-case';
import { SearchLearningTestCopySourcesUseCase } from '../../application/use-cases/search-learning-test-copy-sources.use-case';
import { LEARNING_TOPIC_EXERCISE_REMOVAL } from '../../application/commands/remove-learning-topic-exercise.command';
import { LEARNING_TOPIC_DELETION_CHOICE } from '../../application/commands/delete-learning-topic.command';
import {
  LearningTestCopySourceEnglishLevelFilterGraphqlEnum,
  LearningTestCopySourceSortGraphqlEnum,
  LearningTestCopySourcesPageGraphqlDto,
} from './learning-test-copy-source.graphql.dto';
import { SearchLearningOwnedTopicLibraryUseCase } from '../../application/use-cases/search-learning-owned-topic-library.use-case';
import { LearningOwnedTopicLibraryPageGraphqlDto } from './learning-owned-topic-library.graphql.dto';

@Resolver()
export class LearningTopicResolver {
  constructor(
    private readonly createLearningTopicUseCase: CreateLearningTopicUseCase,
    private readonly getLearningTopicDraftUseCase: GetLearningTopicDraftUseCase,
    private readonly saveLearningTopicDraftUseCase: SaveLearningTopicDraftUseCase,
    private readonly copyLearningTestToTopicUseCase: CopyLearningTestToTopicUseCase,
    private readonly authoringTickets: IssueLearningAuthoringTicketUseCase,
    private readonly publishLearningTopicUseCase: PublishLearningTopicUseCase,
    private readonly removeLearningTopicExerciseUseCase: RemoveLearningTopicExerciseUseCase,
    private readonly searchLearningTestCopySourcesUseCase: SearchLearningTestCopySourcesUseCase,
    private readonly restoreLearningTopicExerciseUseCase: RestoreLearningTopicExerciseUseCase,
    private readonly deleteLearningTopicUseCase: DeleteLearningTopicUseCase,
    private readonly searchLearningOwnedTopicLibraryUseCase: SearchLearningOwnedTopicLibraryUseCase,
  ) {}

  @Query(() => LearningOwnedTopicLibraryPageGraphqlDto)
  @UseGuards(GqlJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000, getTracker: getLearningRequestTracker } })
  learningOwnedTopics(
    @Args('page', { type: () => Int, defaultValue: 1 }) page: number,
    @Args('pageSize', { type: () => Int, defaultValue: 20 }) pageSize: number,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): ReturnType<SearchLearningOwnedTopicLibraryUseCase['execute']> {
    return this.searchLearningOwnedTopicLibraryUseCase.execute({
      actorUserId: context.req.user.id,
      page,
      pageSize,
    });
  }

  @Query(() => LearningTestCopySourcesPageGraphqlDto)
  @UseGuards(GqlJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000, getTracker: getLearningRequestTracker } })
  learningTestCopySources(
    @Args('search', { type: () => String, defaultValue: '' }) search: string,
    @Args('englishLevel', {
      type: () => LearningTestCopySourceEnglishLevelFilterGraphqlEnum,
      nullable: true,
    })
    englishLevel: string | undefined,
    @Args('sort', {
      type: () => LearningTestCopySourceSortGraphqlEnum,
      defaultValue: 'NEWEST',
    })
    sort: string,
    @Args('page', { type: () => Int, defaultValue: 1 }) page: number,
    @Args('pageSize', { type: () => Int, defaultValue: 20 }) pageSize: number,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): ReturnType<SearchLearningTestCopySourcesUseCase['execute']> {
    return this.searchLearningTestCopySourcesUseCase.execute({
      actorUserId: context.req.user.id,
      search,
      englishLevel,
      sort,
      page,
      pageSize,
    });
  }

  @Mutation(() => CreatedLearningTopicGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  createLearningTopic(
    @Args('operationId', { type: () => String }) operationId: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<CreatedLearningTopicGraphqlDto> {
    return this.createLearningTopicUseCase.execute({
      actorUserId: context.req.user.id,
      operationId,
    });
  }

  @Query(() => LearningTopicDraftGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  learningTopicDraft(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<LearningTopicDraftGraphqlDto> {
    return this.getLearningTopicDraftUseCase.execute({
      topicId,
      actorUserId: context.req.user.id,
    });
  }

  @Mutation(() => SavedLearningTopicDraftGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  saveLearningTopicDraft(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('expectedRevision', { type: () => Int }) expectedRevision: number,
    @Args('content', { type: () => LearningJsonScalar }) content: unknown,
    @Args('exerciseOrder', { type: () => [ID], nullable: true })
    exerciseOrder: readonly string[] | undefined,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<SavedLearningTopicDraftGraphqlDto> {
    return this.saveLearningTopicDraftUseCase.execute({
      topicId,
      actorUserId: context.req.user.id,
      expectedRevision,
      content,
      exerciseOrder,
    });
  }

  @Mutation(() => CopiedLearningTestToTopicGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  copyLearningTestToTopic(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('sourceTestId', { type: () => ID }) sourceTestId: string,
    @Args('sourceSnapshot', { type: () => LearningTestCopySnapshotGraphqlEnum })
    sourceSnapshot: LearningTestCopySnapshot,
    @Args('expectedSourceRevision', { type: () => Int })
    expectedSourceRevision: number,
    @Args('expectedTopicRevision', { type: () => Int }) expectedTopicRevision: number,
    @Args('operationId', { type: () => String }) operationId: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<CopiedLearningTestToTopicGraphqlDto> {
    return this.copyLearningTestToTopicUseCase.execute({
      actorUserId: context.req.user.id,
      topicId,
      sourceTestId,
      sourceSnapshot,
      expectedSourceRevision,
      expectedTopicRevision,
      operationId,
    });
  }

  @Mutation(() => RemovedLearningTopicExerciseGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  removeLearningTopicExercise(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('testId', { type: () => ID }) testId: string,
    @Args('expectedRevision', { type: () => Int }) expectedRevision: number,
    @Args('choice', { type: () => LEARNING_TOPIC_EXERCISE_REMOVAL })
    choice: keyof typeof LEARNING_TOPIC_EXERCISE_REMOVAL,
    @Args('operationId', { type: () => String }) operationId: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<RemovedLearningTopicExerciseGraphqlDto> {
    return this.removeLearningTopicExerciseUseCase.execute({
      actorUserId: context.req.user.id,
      topicId,
      testId,
      expectedRevision,
      choice: LEARNING_TOPIC_EXERCISE_REMOVAL[choice],
      operationId,
    });
  }

  @Mutation(() => RestoredLearningTopicExerciseGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  restoreLearningTopicExercise(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('testId', { type: () => ID }) testId: string,
    @Args('expectedRevision', { type: () => Int }) expectedRevision: number,
    @Args('operationId', { type: () => String }) operationId: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<RestoredLearningTopicExerciseGraphqlDto> {
    return this.restoreLearningTopicExerciseUseCase.execute({
      actorUserId: context.req.user.id,
      topicId,
      testId,
      expectedRevision,
      operationId,
    });
  }

  @Mutation(() => DeletedLearningTopicGraphqlDto)
  @UseGuards(GqlJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000, getTracker: getLearningRequestTracker } })
  deleteLearningTopic(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('expectedRevision', { type: () => Int }) expectedRevision: number,
    @Args('choice', { type: () => LEARNING_TOPIC_DELETION_CHOICE })
    choice: keyof typeof LEARNING_TOPIC_DELETION_CHOICE,
    @Args('operationId', { type: () => String }) operationId: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<DeletedLearningTopicGraphqlDto> {
    return this.deleteLearningTopicUseCase.execute({
      actorUserId: context.req.user.id,
      topicId,
      expectedRevision,
      choice: LEARNING_TOPIC_DELETION_CHOICE[choice],
      operationId,
    });
  }

  @Mutation(() => LearningTopicAuthoringTicketGraphqlDto)
  @UseGuards(GqlJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000, getTracker: getLearningRequestTracker } })
  issueLearningTopicPublicationTicket(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('expectedRevision', { type: () => Int }) expectedRevision: number,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): LearningTopicAuthoringTicketGraphqlDto {
    return this.authoringTickets.execute(
      { operationName: 'PUBLISH_TOPIC', topicId, revision: expectedRevision },
      context.req.user.id,
    );
  }

  @Mutation(() => PublishedLearningTopicGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  publishLearningTopic(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('expectedRevision', { type: () => Int }) expectedRevision: number,
    @Args('ticket') ticket: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<PublishedLearningTopicGraphqlDto> {
    return this.publishLearningTopicUseCase.execute({
      topicId,
      expectedRevision,
      ticket,
      actorUserId: context.req.user.id,
    });
  }
}
