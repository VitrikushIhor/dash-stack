import { Args, Context, ID, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import type {
  AuthenticatedLearningGraphqlContext,
  LearningGraphqlContext,
} from './learning-graphql-context';
import { GqlJwtAuthGuard } from '../../../auth/presentation/guards/gql-jwt-auth.guard';
import { GqlOptionalJwtAuthGuard } from '../../../auth/presentation/guards/gql-optional-jwt-auth.guard';
import { GqlThrottlerGuard } from '../../../auth/presentation/guards/gql-throttler.guard';
import { getLearningRequestTracker } from '../../../common/throttling/learning-request-tracker';
import { Throttle } from '@nestjs/throttler';
import { CreateLearningTopicUseCase } from '../../application/use-cases/authoring/create-learning-topic.use-case';
import { GetLearningTopicDraftUseCase } from '../../application/use-cases/authoring/get-learning-topic-draft.use-case';
import { SaveLearningTopicDraftUseCase } from '../../application/use-cases/authoring/save-learning-topic-draft.use-case';
import { LearningJsonScalar } from './learning-json.scalar';
import {
  CreatedLearningTopicGraphqlDto,
  LearningTopicDraftGraphqlDto,
  SavedLearningTopicDraftGraphqlDto,
  CopiedLearningTestToTopicGraphqlDto,
  LearningTopicAuthoringTicketGraphqlDto,
  PublishedLearningTopicGraphqlDto,
  RemovedLearningTopicExerciseGraphqlDto,
  ChangedLearningTopicVisibilityGraphqlDto,
  LearningTopicOpeningTicketGraphqlDto,
  LearningTopicExerciseOpeningTicketGraphqlDto,
  OpenedLearningTopicGraphqlDto,
  LearningTopicCatalogPageGraphqlDto,
  RestoredLearningTopicExerciseGraphqlDto,
  DeletedLearningTopicGraphqlDto,
} from './learning-topic.graphql.dto';
import { CopyLearningTestToTopicUseCase } from '../../application/use-cases/authoring/copy-learning-test-to-topic.use-case';
import { CopyPublishedTopicExerciseToTopicUseCase } from '../../application/use-cases/authoring/copy-published-topic-exercise-to-topic.use-case';
import {
  LEARNING_TEST_COPY_SNAPSHOT,
  type LearningTestCopySnapshot,
} from '../../domain/enums/learning-test-copy-snapshot';
import { IssueLearningAuthoringTicketUseCase } from '../../application/use-cases/authoring/issue-learning-authoring-ticket.use-case';
import { PublishLearningTopicUseCase } from '../../application/use-cases/authoring/publish-learning-topic.use-case';
import { LEARNING_OPERATION_NAME } from '../../application/ports/learning-operation-ticket.port';
import { RemoveLearningTopicExerciseUseCase } from '../../application/use-cases/authoring/remove-learning-topic-exercise.use-case';
import {
  LEARNING_TOPIC_EXERCISE_REMOVAL,
  type LearningTopicExerciseRemovalChoice,
} from '../../application/commands/authoring/remove-learning-topic-exercise.command';
import { RestoreLearningTopicExerciseUseCase } from '../../application/use-cases/authoring/restore-learning-topic-exercise.use-case';
import { DeleteLearningTopicUseCase } from '../../application/use-cases/authoring/delete-learning-topic.use-case';
import { LEARNING_TOPIC_DELETION_CHOICE } from '../../application/commands/authoring/delete-learning-topic.command';
import { SearchLearningTestCopySourcesUseCase } from '../../application/use-cases/catalog/search-learning-test-copy-sources.use-case';
import { LearningTestCopySourcesPageGraphqlDto } from './learning-test-copy-source.graphql.dto';
import { ChangeLearningTopicVisibilityUseCase } from '../../application/use-cases/authoring/change-learning-topic-visibility.use-case';
import { IssueLearningTopicOpeningTicketUseCase } from '../../application/use-cases/player/issue-learning-topic-opening-ticket.use-case';
import { OpenLearningTopicUseCase } from '../../application/use-cases/player/open-learning-topic.use-case';
import { IssueLearningTopicExerciseOpeningTicketUseCase } from '../../application/use-cases/player/issue-learning-topic-exercise-opening-ticket.use-case';
import { OpenLearningTestUseCase } from '../../application/use-cases/player/open-learning-test.use-case';
import type { LearningTestVisibility } from '../../domain/enums/learning-test-visibility';
import {
  LearningTestVisibilityGraphqlEnum,
  OpenedLearningTestGraphqlDto,
} from './learning-test.graphql.dto';
import { shouldExcludeFromLearningViewCount } from './learning-view-count-exclusion';
import {
  LEARNING_TEST_COPY_SOURCE_LEVEL_FILTER,
  LEARNING_TEST_COPY_SOURCE_LIMITS,
  LEARNING_TEST_COPY_SOURCE_SORT,
} from '../../domain/tests/learning-test-copy-source-search';
import {
  LEARNING_TOPIC_CATALOG_LEVEL_FILTER,
  LEARNING_TOPIC_CATALOG_LIMITS,
  LEARNING_TOPIC_CATALOG_SORT,
} from '../../domain/topics/learning-topic-catalog-search';
import { SearchLearningTopicCatalogUseCase } from '../../application/use-cases/catalog/search-learning-topic-catalog.use-case';
import { SearchLearningOwnedTopicLibraryUseCase } from '../../application/use-cases/catalog/search-learning-owned-topic-library.use-case';
import { LearningOwnedTopicLibraryPageGraphqlDto } from './learning-owned-topic-library.graphql.dto';
import { LEARNING_TOPIC_LIBRARY_LIMITS } from '../../domain/topics/learning-topic-library';

const PUBLICATION_TICKETS_PER_WINDOW = 10;
const PUBLICATION_TICKET_WINDOW_MS = 60_000;
const COPY_SOURCE_SEARCHES_PER_WINDOW = 30;
const COPY_SOURCE_SEARCH_WINDOW_MS = 60_000;
const TOPIC_OPENING_TICKETS_PER_WINDOW = 10;
const TOPIC_OPENINGS_PER_WINDOW = 30;
const TOPIC_OPENING_WINDOW_MS = 60_000;
const TOPIC_EXERCISE_COPIES_PER_WINDOW = 20;
const TOPIC_EXERCISE_COPY_WINDOW_MS = 60_000;
const TOPIC_DELETIONS_PER_WINDOW = 10;
const TOPIC_DELETION_WINDOW_MS = 60_000;
const TOPIC_CATALOG_SEARCHES_PER_WINDOW = 30;
const TOPIC_CATALOG_SEARCH_WINDOW_MS = 60_000;
const OWNED_TOPIC_LIBRARY_SEARCHES_PER_WINDOW = 30;
const OWNED_TOPIC_LIBRARY_SEARCH_WINDOW_MS = 60_000;

@Resolver()
export class LearningTopicResolver {
  constructor(
    private readonly createLearningTopicUseCase: CreateLearningTopicUseCase,
    private readonly getLearningTopicDraftUseCase: GetLearningTopicDraftUseCase,
    private readonly saveLearningTopicDraftUseCase: SaveLearningTopicDraftUseCase,
    private readonly copyLearningTestToTopicUseCase: CopyLearningTestToTopicUseCase,
    private readonly copyPublishedTopicExerciseToTopicUseCase: CopyPublishedTopicExerciseToTopicUseCase,
    private readonly authoringTickets: IssueLearningAuthoringTicketUseCase,
    private readonly publishLearningTopicUseCase: PublishLearningTopicUseCase,
    private readonly removeLearningTopicExerciseUseCase: RemoveLearningTopicExerciseUseCase,
    private readonly searchLearningTestCopySourcesUseCase: SearchLearningTestCopySourcesUseCase,
    private readonly changeLearningTopicVisibilityUseCase: ChangeLearningTopicVisibilityUseCase,
    private readonly issueLearningTopicOpeningTicketUseCase: IssueLearningTopicOpeningTicketUseCase,
    private readonly openLearningTopicUseCase: OpenLearningTopicUseCase,
    private readonly issueLearningTopicExerciseOpeningTicketUseCase: IssueLearningTopicExerciseOpeningTicketUseCase,
    private readonly openLearningTestUseCase: OpenLearningTestUseCase,
    private readonly searchLearningTopicCatalogUseCase: SearchLearningTopicCatalogUseCase,
    private readonly restoreLearningTopicExerciseUseCase: RestoreLearningTopicExerciseUseCase,
    private readonly deleteLearningTopicUseCase: DeleteLearningTopicUseCase,
    private readonly searchLearningOwnedTopicLibraryUseCase: SearchLearningOwnedTopicLibraryUseCase,
  ) {}

  @Query(() => LearningTopicCatalogPageGraphqlDto)
  @UseGuards(GqlThrottlerGuard)
  @Throttle({
    default: {
      limit: TOPIC_CATALOG_SEARCHES_PER_WINDOW,
      ttl: TOPIC_CATALOG_SEARCH_WINDOW_MS,
      getTracker: getLearningRequestTracker,
    },
  })
  learningTopicCatalog(
    @Args('search', { type: () => String, defaultValue: '' }) search: string,
    @Args('englishLevel', {
      type: () => LEARNING_TOPIC_CATALOG_LEVEL_FILTER,
      nullable: true,
    })
    englishLevel: string | undefined,
    @Args('sort', {
      type: () => LEARNING_TOPIC_CATALOG_SORT,
      defaultValue: LEARNING_TOPIC_CATALOG_SORT.NEWEST,
    })
    sort: string,
    @Args('page', { type: () => Int, defaultValue: LEARNING_TOPIC_CATALOG_LIMITS.FIRST_PAGE })
    page: number,
    @Args('pageSize', {
      type: () => Int,
      defaultValue: LEARNING_TOPIC_CATALOG_LIMITS.DEFAULT_PAGE_SIZE,
    })
    pageSize: number,
  ): ReturnType<SearchLearningTopicCatalogUseCase['execute']> {
    return this.searchLearningTopicCatalogUseCase.execute({
      search,
      englishLevel,
      sort,
      page,
      pageSize,
    });
  }

  @Query(() => LearningOwnedTopicLibraryPageGraphqlDto)
  @UseGuards(GqlJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({
    default: {
      limit: OWNED_TOPIC_LIBRARY_SEARCHES_PER_WINDOW,
      ttl: OWNED_TOPIC_LIBRARY_SEARCH_WINDOW_MS,
      getTracker: getLearningRequestTracker,
    },
  })
  learningOwnedTopicLibrary(
    @Args('page', { type: () => Int, defaultValue: LEARNING_TOPIC_LIBRARY_LIMITS.FIRST_PAGE })
    page: number,
    @Args('pageSize', {
      type: () => Int,
      defaultValue: LEARNING_TOPIC_LIBRARY_LIMITS.DEFAULT_PAGE_SIZE,
    })
    pageSize: number,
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
  @Throttle({
    default: {
      limit: COPY_SOURCE_SEARCHES_PER_WINDOW,
      ttl: COPY_SOURCE_SEARCH_WINDOW_MS,
      getTracker: getLearningRequestTracker,
    },
  })
  learningTestCopySources(
    @Args('search', { type: () => String, defaultValue: '' }) search: string,
    @Args('englishLevel', {
      type: () => LEARNING_TEST_COPY_SOURCE_LEVEL_FILTER,
      nullable: true,
    })
    englishLevel: string | undefined,
    @Args('sort', {
      type: () => LEARNING_TEST_COPY_SOURCE_SORT,
      defaultValue: LEARNING_TEST_COPY_SOURCE_SORT.NEWEST,
    })
    sort: string,
    @Args('page', { type: () => Int, defaultValue: LEARNING_TEST_COPY_SOURCE_LIMITS.FIRST_PAGE })
    page: number,
    @Args('pageSize', {
      type: () => Int,
      defaultValue: LEARNING_TEST_COPY_SOURCE_LIMITS.DEFAULT_PAGE_SIZE,
    })
    pageSize: number,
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
    exerciseOrder: readonly string[] | null | undefined,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<SavedLearningTopicDraftGraphqlDto> {
    return this.saveLearningTopicDraftUseCase.execute({
      topicId,
      actorUserId: context.req.user.id,
      expectedRevision,
      content,
      exerciseOrder: exerciseOrder ?? undefined,
    });
  }

  @Mutation(() => CopiedLearningTestToTopicGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  copyLearningTestToTopic(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('sourceTestId', { type: () => ID }) sourceTestId: string,
    @Args('sourceSnapshot', { type: () => LEARNING_TEST_COPY_SNAPSHOT })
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

  @Mutation(() => CopiedLearningTestToTopicGraphqlDto)
  @UseGuards(GqlJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({
    default: {
      limit: TOPIC_EXERCISE_COPIES_PER_WINDOW,
      ttl: TOPIC_EXERCISE_COPY_WINDOW_MS,
      getTracker: getLearningRequestTracker,
    },
  })
  copyPublishedTopicExerciseToTopic(
    @Args('destinationTopicId', { type: () => ID }) destinationTopicId: string,
    @Args('sourceTopicId', { type: () => ID }) sourceTopicId: string,
    @Args('sourceTopicVersion', { type: () => Int }) sourceTopicVersion: number,
    @Args('sourceTestId', { type: () => ID }) sourceTestId: string,
    @Args('expectedDestinationRevision', { type: () => Int })
    expectedDestinationRevision: number,
    @Args('operationId', { type: () => String }) operationId: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<CopiedLearningTestToTopicGraphqlDto> {
    return this.copyPublishedTopicExerciseToTopicUseCase.execute({
      actorUserId: context.req.user.id,
      destinationTopicId,
      sourceTopicId,
      sourceTopicVersion,
      sourceTestId,
      expectedDestinationRevision,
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
    choice: LearningTopicExerciseRemovalChoice,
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
  @Throttle({
    default: {
      limit: TOPIC_DELETIONS_PER_WINDOW,
      ttl: TOPIC_DELETION_WINDOW_MS,
      getTracker: getLearningRequestTracker,
    },
  })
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
  @Throttle({
    default: {
      limit: PUBLICATION_TICKETS_PER_WINDOW,
      ttl: PUBLICATION_TICKET_WINDOW_MS,
      getTracker: getLearningRequestTracker,
    },
  })
  issueLearningTopicPublicationTicket(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('expectedRevision', { type: () => Int }) expectedRevision: number,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): LearningTopicAuthoringTicketGraphqlDto {
    return this.authoringTickets.execute(
      { operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC, topicId, revision: expectedRevision },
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

  @Mutation(() => LearningTopicAuthoringTicketGraphqlDto)
  @UseGuards(GqlJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({
    default: {
      limit: PUBLICATION_TICKETS_PER_WINDOW,
      ttl: PUBLICATION_TICKET_WINDOW_MS,
      getTracker: getLearningRequestTracker,
    },
  })
  issueLearningTopicVisibilityTicket(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('expectedAccessRevision', { type: () => Int }) expectedAccessRevision: number,
    @Args('visibility', { type: () => LearningTestVisibilityGraphqlEnum })
    visibility: LearningTestVisibility,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): LearningTopicAuthoringTicketGraphqlDto {
    return this.authoringTickets.execute(
      {
        operationName: LEARNING_OPERATION_NAME.CHANGE_TOPIC_VISIBILITY,
        topicId,
        revision: expectedAccessRevision,
        visibility,
      },
      context.req.user.id,
    );
  }

  @Mutation(() => ChangedLearningTopicVisibilityGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  changeLearningTopicVisibility(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('expectedAccessRevision', { type: () => Int }) expectedAccessRevision: number,
    @Args('visibility', { type: () => LearningTestVisibilityGraphqlEnum })
    visibility: LearningTestVisibility,
    @Args('ticket') ticket: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<ChangedLearningTopicVisibilityGraphqlDto> {
    return this.changeLearningTopicVisibilityUseCase.execute({
      topicId,
      expectedAccessRevision,
      visibility,
      ticket,
      actorUserId: context.req.user.id,
    });
  }

  @Mutation(() => LearningTopicOpeningTicketGraphqlDto)
  @UseGuards(GqlOptionalJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({
    default: {
      limit: TOPIC_OPENING_TICKETS_PER_WINDOW,
      ttl: TOPIC_OPENING_WINDOW_MS,
      getTracker: getLearningRequestTracker,
    },
  })
  issueLearningTopicOpeningTicket(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Context() context: LearningGraphqlContext,
  ): LearningTopicOpeningTicketGraphqlDto {
    return this.issueLearningTopicOpeningTicketUseCase.execute({
      topicId,
      actorUserId: context.req.user?.id,
    });
  }

  @Mutation(() => OpenedLearningTopicGraphqlDto)
  @UseGuards(GqlOptionalJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({
    default: {
      limit: TOPIC_OPENINGS_PER_WINDOW,
      ttl: TOPIC_OPENING_WINDOW_MS,
      getTracker: getLearningRequestTracker,
    },
  })
  openLearningTopic(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('ticket') ticket: string,
    @Context() context: LearningGraphqlContext,
  ): Promise<OpenedLearningTopicGraphqlDto> {
    return this.openLearningTopicUseCase.execute({
      topicId,
      ticket,
      actorUserId: context.req.user?.id,
      excludeFromViewCount: shouldExcludeFromLearningViewCount(context),
    });
  }

  @Mutation(() => LearningTopicExerciseOpeningTicketGraphqlDto)
  @UseGuards(GqlOptionalJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({
    default: {
      limit: TOPIC_OPENING_TICKETS_PER_WINDOW,
      ttl: TOPIC_OPENING_WINDOW_MS,
      getTracker: getLearningRequestTracker,
    },
  })
  issueLearningTopicExerciseOpeningTicket(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('testId', { type: () => ID }) testId: string,
    @Context() context: LearningGraphqlContext,
  ): LearningTopicExerciseOpeningTicketGraphqlDto {
    return this.issueLearningTopicExerciseOpeningTicketUseCase.execute({
      topicId,
      testId,
      actorUserId: context.req.user?.id,
    });
  }

  @Mutation(() => OpenedLearningTestGraphqlDto)
  @UseGuards(GqlOptionalJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({
    default: {
      limit: TOPIC_OPENINGS_PER_WINDOW,
      ttl: TOPIC_OPENING_WINDOW_MS,
      getTracker: getLearningRequestTracker,
    },
  })
  openLearningTopicExercise(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('testId', { type: () => ID }) testId: string,
    @Args('ticket') ticket: string,
    @Context() context: LearningGraphqlContext,
  ): ReturnType<OpenLearningTestUseCase['execute']> {
    return this.openLearningTestUseCase.execute({
      topicId,
      testId,
      ticket,
      actorUserId: context.req.user?.id,
      excludeFromViewCount: shouldExcludeFromLearningViewCount(context),
    });
  }
}
