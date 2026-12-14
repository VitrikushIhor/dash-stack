import { IssueLearningAuthoringTicketUseCase } from '../../application/use-cases/authoring/issue-learning-authoring-ticket.use-case';
import { UseGuards } from '@nestjs/common';
import { Args, Context, ID, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Throttle } from '@nestjs/throttler';
import { GqlJwtAuthGuard } from '../../../auth/presentation/guards/gql-jwt-auth.guard';
import { GqlOptionalJwtAuthGuard } from '../../../auth/presentation/guards/gql-optional-jwt-auth.guard';
import { GqlThrottlerGuard } from '../../../auth/presentation/guards/gql-throttler.guard';
import { getLearningRequestTracker } from '../../../common/throttling/learning-request-tracker';
import { CreateLearningTestUseCase } from '../../application/use-cases/authoring/create-learning-test.use-case';
import { GetLearningTestDraftUseCase } from '../../application/use-cases/authoring/get-learning-test-draft.use-case';
import { SaveLearningTestDraftUseCase } from '../../application/use-cases/authoring/save-learning-test-draft.use-case';
import { PublishLearningTestUseCase } from '../../application/use-cases/authoring/publish-learning-test.use-case';
import { ChangeLearningTestVisibilityUseCase } from '../../application/use-cases/authoring/change-learning-test-visibility.use-case';
import { DeleteBlockedLearningTestUseCase } from '../../application/use-cases/authoring/delete-blocked-learning-test.use-case';
import { IssueLearningTestOpeningTicketUseCase } from '../../application/use-cases/player/issue-learning-test-opening-ticket.use-case';
import { OpenLearningTestUseCase } from '../../application/use-cases/player/open-learning-test.use-case';
import { IssueLearningTestSubmissionTicketUseCase } from '../../application/use-cases/player/issue-learning-test-submission-ticket.use-case';
import { SubmitLearningTestUseCase } from '../../application/use-cases/player/submit-learning-test.use-case';
import { GetLearningTestResultUseCase } from '../../application/use-cases/player/get-learning-test-result.use-case';
import {
  CreatedLearningTestGraphqlDto,
  LearningTestAuthoringTicketGraphqlDto,
  LearningTestDraftGraphqlDto,
  SavedLearningTestDraftGraphqlDto,
  PublishedLearningTestGraphqlDto,
  ChangedLearningTestVisibilityGraphqlDto,
  LearningTestVisibilityGraphqlEnum,
  LearningTestOpeningTicketGraphqlDto,
  OpenedLearningTestGraphqlDto,
  LearningTestSubmissionTicketGraphqlDto,
  SubmittedLearningTestGraphqlDto,
  DeletedBlockedLearningTestGraphqlDto,
} from './learning-test.graphql.dto';
import type { LearningTestVisibility } from '../../domain/enums/learning-test-visibility';
import { LearningJsonScalar } from './learning-json.scalar';
import type {
  AuthenticatedLearningGraphqlContext,
  LearningGraphqlContext,
} from './learning-graphql-context';
import { shouldExcludeFromLearningViewCount } from './learning-view-count-exclusion';
import { SearchLearningTestCatalogUseCase } from '../../application/use-cases/catalog/search-learning-test-catalog.use-case';
import {
  LEARNING_TEST_CATALOG_LEVEL_FILTER,
  LEARNING_TEST_CATALOG_LIMITS,
  LEARNING_TEST_CATALOG_SORT,
} from '../../domain/tests/learning-test-catalog-search';
import { LearningTestCatalogPageGraphqlDto } from './learning-test-catalog.graphql.dto';

import { SearchLearningOwnedTestLibraryUseCase } from '../../application/use-cases/catalog/search-learning-owned-test-library.use-case';
import { LEARNING_TEST_LIBRARY_LIMITS } from '../../domain/tests/learning-test-library';
import { LearningOwnedTestLibraryPageGraphqlDto } from './learning-owned-test-library.graphql.dto';

const TEST_CATALOG_SEARCHES_PER_WINDOW = 30;
const TEST_LIBRARY_SEARCHES_PER_WINDOW = 30;
const TEST_LIBRARY_SEARCH_WINDOW_MS = 60_000;
const TEST_CATALOG_SEARCH_WINDOW_MS = 60_000;

@Resolver()
export class LearningTestResolver {
  constructor(
    private readonly authoringTickets: IssueLearningAuthoringTicketUseCase,
    private readonly createLearningTestUseCase: CreateLearningTestUseCase,
    private readonly getLearningTestDraftUseCase: GetLearningTestDraftUseCase,
    private readonly saveLearningTestDraftUseCase: SaveLearningTestDraftUseCase,
    private readonly publishLearningTestUseCase: PublishLearningTestUseCase,
    private readonly changeLearningTestVisibilityUseCase: ChangeLearningTestVisibilityUseCase,
    private readonly issueLearningTestOpeningTicketUseCase: IssueLearningTestOpeningTicketUseCase,
    private readonly openLearningTestUseCase: OpenLearningTestUseCase,
    private readonly issueLearningTestSubmissionTicketUseCase: IssueLearningTestSubmissionTicketUseCase,
    private readonly submitLearningTestUseCase: SubmitLearningTestUseCase,
    private readonly getLearningTestResultUseCase: GetLearningTestResultUseCase,
    private readonly searchLearningTestCatalogUseCase: SearchLearningTestCatalogUseCase,
    private readonly searchLearningOwnedTestLibraryUseCase: SearchLearningOwnedTestLibraryUseCase,
    private readonly deleteBlockedLearningTestUseCase: DeleteBlockedLearningTestUseCase,
  ) {}

  @Query(() => LearningOwnedTestLibraryPageGraphqlDto)
  @UseGuards(GqlJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({
    default: {
      limit: TEST_LIBRARY_SEARCHES_PER_WINDOW,
      ttl: TEST_LIBRARY_SEARCH_WINDOW_MS,
      getTracker: getLearningRequestTracker,
    },
  })
  learningOwnedTestLibrary(
    @Args('page', { type: () => Int, defaultValue: LEARNING_TEST_LIBRARY_LIMITS.FIRST_PAGE })
    page: number,
    @Args('pageSize', {
      type: () => Int,
      defaultValue: LEARNING_TEST_LIBRARY_LIMITS.DEFAULT_PAGE_SIZE,
    })
    pageSize: number,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): ReturnType<SearchLearningOwnedTestLibraryUseCase['execute']> {
    return this.searchLearningOwnedTestLibraryUseCase.execute({
      actorUserId: context.req.user.id,
      page,
      pageSize,
    });
  }

  @Query(() => LearningTestCatalogPageGraphqlDto)
  @UseGuards(GqlThrottlerGuard)
  @Throttle({
    default: {
      limit: TEST_CATALOG_SEARCHES_PER_WINDOW,
      ttl: TEST_CATALOG_SEARCH_WINDOW_MS,
      getTracker: getLearningRequestTracker,
    },
  })
  learningTestCatalog(
    @Args('search', { type: () => String, defaultValue: '' }) search: string,
    @Args('englishLevel', {
      type: () => LEARNING_TEST_CATALOG_LEVEL_FILTER,
      nullable: true,
    })
    englishLevel: string | undefined,
    @Args('sort', {
      type: () => LEARNING_TEST_CATALOG_SORT,
      defaultValue: LEARNING_TEST_CATALOG_SORT.NEWEST,
    })
    sort: string,
    @Args('page', { type: () => Int, defaultValue: LEARNING_TEST_CATALOG_LIMITS.FIRST_PAGE })
    page: number,
    @Args('pageSize', {
      type: () => Int,
      defaultValue: LEARNING_TEST_CATALOG_LIMITS.DEFAULT_PAGE_SIZE,
    })
    pageSize: number,
  ): ReturnType<SearchLearningTestCatalogUseCase['execute']> {
    return this.searchLearningTestCatalogUseCase.execute({
      search,
      englishLevel,
      sort,
      page,
      pageSize,
    });
  }

  @Mutation(() => CreatedLearningTestGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  createLearningTest(
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<CreatedLearningTestGraphqlDto> {
    return this.createLearningTestUseCase.execute({
      actorUserId: context.req.user.id,
    });
  }

  @Query(() => LearningTestDraftGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  learningTestDraft(
    @Args('testId', { type: () => ID }) testId: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<LearningTestDraftGraphqlDto> {
    return this.getLearningTestDraftUseCase.execute({
      testId,
      actorUserId: context.req.user.id,
    });
  }

  @Mutation(() => SavedLearningTestDraftGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  saveLearningTestDraft(
    @Args('testId', { type: () => ID }) testId: string,
    @Args('expectedRevision', { type: () => Int }) expectedRevision: number,
    @Args('content', { type: () => LearningJsonScalar }) content: unknown,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<SavedLearningTestDraftGraphqlDto> {
    return this.saveLearningTestDraftUseCase.execute({
      testId,
      actorUserId: context.req.user.id,
      expectedRevision,
      content,
    });
  }

  @Mutation(() => PublishedLearningTestGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  publishLearningTest(
    @Args('ticket') ticket: string,
    @Args('testId', { type: () => ID }) testId: string,
    @Args('expectedRevision', { type: () => Int }) expectedRevision: number,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<PublishedLearningTestGraphqlDto> {
    return this.publishLearningTestUseCase.execute({
      ticket,
      testId,
      actorUserId: context.req.user.id,
      expectedRevision,
    });
  }

  @Mutation(() => ChangedLearningTestVisibilityGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  changeLearningTestVisibility(
    @Args('ticket') ticket: string,
    @Args('expectedAccessRevision', { type: () => Int }) expectedAccessRevision: number,
    @Args('testId', { type: () => ID }) testId: string,
    @Args('visibility', { type: () => LearningTestVisibilityGraphqlEnum })
    visibility: LearningTestVisibility,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<ChangedLearningTestVisibilityGraphqlDto> {
    return this.changeLearningTestVisibilityUseCase.execute({
      ticket,
      expectedAccessRevision,
      testId,
      actorUserId: context.req.user.id,
      visibility,
    });
  }

  @Mutation(() => DeletedBlockedLearningTestGraphqlDto)
  @UseGuards(GqlJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000, getTracker: getLearningRequestTracker } })
  deleteBlockedLearningTest(
    @Args('testId', { type: () => ID }) testId: string,
    @Args('operationId', { type: () => String }) operationId: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<DeletedBlockedLearningTestGraphqlDto> {
    return this.deleteBlockedLearningTestUseCase.execute({
      actorUserId: context.req.user.id,
      testId,
      operationId,
    });
  }

  @Mutation(() => LearningTestAuthoringTicketGraphqlDto)
  @UseGuards(GqlJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000, getTracker: getLearningRequestTracker } })
  issueLearningTestPublicationTicket(
    @Args('testId', { type: () => ID }) testId: string,
    @Args('expectedRevision', { type: () => Int }) expectedRevision: number,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): LearningTestAuthoringTicketGraphqlDto {
    return this.authoringTickets.execute(
      { operationName: 'PUBLISH_TEST', testId, revision: expectedRevision },
      context.req.user.id,
    );
  }

  @Mutation(() => LearningTestAuthoringTicketGraphqlDto)
  @UseGuards(GqlJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  issueLearningTestVisibilityTicket(
    @Args('testId', { type: () => ID }) testId: string,
    @Args('expectedAccessRevision', { type: () => Int }) expectedAccessRevision: number,
    @Args('visibility', { type: () => LearningTestVisibilityGraphqlEnum })
    visibility: LearningTestVisibility,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): LearningTestAuthoringTicketGraphqlDto {
    return this.authoringTickets.execute(
      {
        operationName: 'CHANGE_TEST_VISIBILITY',
        testId,
        revision: expectedAccessRevision,
        visibility,
      },
      context.req.user.id,
    );
  }

  @Mutation(() => LearningTestOpeningTicketGraphqlDto)
  @UseGuards(GqlOptionalJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  issueLearningTestOpeningTicket(
    @Args('testId', { type: () => ID }) testId: string,
    @Context() context: LearningGraphqlContext,
  ): LearningTestOpeningTicketGraphqlDto {
    return this.issueLearningTestOpeningTicketUseCase.execute({
      testId,
      actorUserId: context.req.user?.id,
    });
  }

  @Mutation(() => OpenedLearningTestGraphqlDto)
  @UseGuards(GqlOptionalJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000, getTracker: getLearningRequestTracker } })
  openLearningTest(
    @Args('testId', { type: () => ID }) testId: string,
    @Args('ticket') ticket: string,
    @Context() context: LearningGraphqlContext,
  ): ReturnType<OpenLearningTestUseCase['execute']> {
    return this.openLearningTestUseCase.execute({
      testId,
      ticket,
      actorUserId: context.req.user?.id,
      excludeFromViewCount: shouldExcludeFromLearningViewCount(context),
    });
  }

  @Mutation(() => LearningTestSubmissionTicketGraphqlDto)
  @UseGuards(GqlOptionalJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  issueLearningTestSubmissionTicket(
    @Args('openingId', { type: () => ID }) openingId: string,
    @Args('answers', { type: () => LearningJsonScalar }) answers: unknown,
    @Context() context: LearningGraphqlContext,
  ): LearningTestSubmissionTicketGraphqlDto {
    return this.issueLearningTestSubmissionTicketUseCase.execute({
      openingId,
      answers,
      actorUserId: context.req.user?.id,
    });
  }

  @Mutation(() => SubmittedLearningTestGraphqlDto)
  @UseGuards(GqlOptionalJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  submitLearningTest(
    @Args('openingId', { type: () => ID }) openingId: string,
    @Args('ticket') ticket: string,
    @Args('answers', { type: () => LearningJsonScalar }) answers: unknown,
    @Args('openingCapability', { type: () => String, nullable: true })
    openingCapability: string | undefined,
    @Context() context: LearningGraphqlContext,
  ): ReturnType<SubmitLearningTestUseCase['execute']> {
    return this.submitLearningTestUseCase.execute({
      openingId,
      ticket,
      answers,
      openingCapability,
      actorUserId: context.req.user?.id,
    });
  }

  @Mutation(() => SubmittedLearningTestGraphqlDto)
  @UseGuards(GqlOptionalJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  learningTestResult(
    @Args('attemptId', { type: () => ID }) attemptId: string,
    @Args('resultCapability', { type: () => String, nullable: true })
    resultCapability: string | undefined,
    @Context() context: LearningGraphqlContext,
  ): ReturnType<GetLearningTestResultUseCase['execute']> {
    return this.getLearningTestResultUseCase.execute({
      attemptId,
      resultCapability,
      actorUserId: context.req.user?.id,
    });
  }

  @Query(() => SubmittedLearningTestGraphqlDto, { nullable: true })
  @UseGuards(GqlJwtAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  latestLearningTestResult(
    @Args('testId', { type: () => ID }) testId: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): ReturnType<GetLearningTestResultUseCase['latest']> {
    return this.getLearningTestResultUseCase.latest({ testId, actorUserId: context.req.user.id });
  }
}
