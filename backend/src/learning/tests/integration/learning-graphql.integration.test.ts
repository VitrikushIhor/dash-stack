import { Prisma } from '@prisma/client';
import { LEARNING_OPERATION_NAME } from '../../application/ports/learning-operation-ticket.port';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT } from '../../application/ports/authoring/learning-topic-exercise-removal.repository.port';
import { LEARNING_TOPIC_EXERCISE_REMOVAL } from '../../application/commands/authoring/remove-learning-topic-exercise.command';
import { LEARNING_TOPIC_DRAFT_EXERCISE_STATUS } from '../../application/dto/authoring/learning-topic-draft-view';
import { HttpAdapterHost } from '@nestjs/core';
import { GraphqlAwarePrismaClientExceptionFilter } from '../../../common/filters/graphql-aware-prisma-client-exception.filter';
import { IssueLearningAuthoringTicketUseCase } from '../../application/use-cases/authoring/issue-learning-authoring-ticket.use-case';
import { ConfigService } from '@nestjs/config';
import { CsrfOriginGuard } from '../../../common/guards/csrf-origin.guard';
import { DomainExceptionFilter } from '../../../common/filters/domain-exception.filter';
import { HttpExceptionFilter } from '../../../common/filters/http-exception.filter';
import { UnexpectedExceptionFilter } from '../../../common/filters/unexpected-exception.filter';
import { ConflictException } from '../../../common/exceptions/domain.exception';
import { Injectable, type INestApplication } from '@nestjs/common';
import { ApolloDriver, type ApolloDriverConfig } from '@nestjs/apollo';
import { GraphQLModule } from '@nestjs/graphql';
import { ThrottlerModule } from '@nestjs/throttler';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule, PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Test } from '@nestjs/testing';
import { z } from 'zod';
import type { AuthUser } from '@common/types/auth-user';
import { GqlJwtAuthGuard } from '../../../auth/presentation/guards/gql-jwt-auth.guard';
import { GqlOptionalJwtAuthGuard } from '../../../auth/presentation/guards/gql-optional-jwt-auth.guard';
import { GqlThrottlerGuard } from '../../../auth/presentation/guards/gql-throttler.guard';
import { CreateLearningTestUseCase } from '../../application/use-cases/authoring/create-learning-test.use-case';
import { GetLearningTestDraftUseCase } from '../../application/use-cases/authoring/get-learning-test-draft.use-case';
import { SaveLearningTestDraftUseCase } from '../../application/use-cases/authoring/save-learning-test-draft.use-case';
import { PublishLearningTestUseCase } from '../../application/use-cases/authoring/publish-learning-test.use-case';
import { ChangeLearningTestVisibilityUseCase } from '../../application/use-cases/authoring/change-learning-test-visibility.use-case';
import { IssueLearningTestOpeningTicketUseCase } from '../../application/use-cases/player/issue-learning-test-opening-ticket.use-case';
import { OpenLearningTestUseCase } from '../../application/use-cases/player/open-learning-test.use-case';
import { IssueLearningTestSubmissionTicketUseCase } from '../../application/use-cases/player/issue-learning-test-submission-ticket.use-case';
import { SubmitLearningTestUseCase } from '../../application/use-cases/player/submit-learning-test.use-case';
import { GetLearningTestResultUseCase } from '../../application/use-cases/player/get-learning-test-result.use-case';
import { LearningJsonScalar } from '../../presentation/graphql/learning-json.scalar';
import { LearningTestResolver } from '../../presentation/graphql/learning-test.resolver';
import { LearningTopicResolver } from '../../presentation/graphql/learning-topic.resolver';
import { CreateLearningTopicUseCase } from '../../application/use-cases/authoring/create-learning-topic.use-case';
import { GetLearningTopicDraftUseCase } from '../../application/use-cases/authoring/get-learning-topic-draft.use-case';
import { SaveLearningTopicDraftUseCase } from '../../application/use-cases/authoring/save-learning-topic-draft.use-case';
import { CopyLearningTestToTopicUseCase } from '../../application/use-cases/authoring/copy-learning-test-to-topic.use-case';
import { CopyPublishedTopicExerciseToTopicUseCase } from '../../application/use-cases/authoring/copy-published-topic-exercise-to-topic.use-case';
import { PublishLearningTopicUseCase } from '../../application/use-cases/authoring/publish-learning-topic.use-case';
import { RemoveLearningTopicExerciseUseCase } from '../../application/use-cases/authoring/remove-learning-topic-exercise.use-case';
import { RestoreLearningTopicExerciseUseCase } from '../../application/use-cases/authoring/restore-learning-topic-exercise.use-case';
import { DeleteLearningTopicUseCase } from '../../application/use-cases/authoring/delete-learning-topic.use-case';
import { SearchLearningTestCopySourcesUseCase } from '../../application/use-cases/catalog/search-learning-test-copy-sources.use-case';
import { ChangeLearningTopicVisibilityUseCase } from '../../application/use-cases/authoring/change-learning-topic-visibility.use-case';
import { IssueLearningTopicOpeningTicketUseCase } from '../../application/use-cases/player/issue-learning-topic-opening-ticket.use-case';
import { OpenLearningTopicUseCase } from '../../application/use-cases/player/open-learning-topic.use-case';
import { IssueLearningTopicExerciseOpeningTicketUseCase } from '../../application/use-cases/player/issue-learning-topic-exercise-opening-ticket.use-case';
import { SearchLearningTopicCatalogUseCase } from '../../application/use-cases/catalog/search-learning-topic-catalog.use-case';
import { SearchLearningTestCatalogUseCase } from '../../application/use-cases/catalog/search-learning-test-catalog.use-case';
import { SearchLearningOwnedTestLibraryUseCase } from '../../application/use-cases/catalog/search-learning-owned-test-library.use-case';
import { ManageLearningPlatformRoleUseCase } from '../../application/use-cases/platform-administration/manage-learning-platform-role.use-case';
import { GetMyLearningPlatformRoleUseCase } from '../../application/use-cases/platform-administration/get-my-learning-platform-role.use-case';
import { LearningPlatformRoleResolver } from '../../presentation/graphql/platform-administration/learning-platform-role.resolver';
import { ReviewLearningTestUseCase } from '../../application/use-cases/content-moderation/review-learning-test.use-case';
import { LearningTestModerationResolver } from '../../presentation/graphql/content-moderation/learning-test-moderation.resolver';
import { ReviewLearningTopicUseCase } from '../../application/use-cases/content-moderation/review-learning-topic.use-case';
import { LearningTopicModerationResolver } from '../../presentation/graphql/content-moderation/learning-topic-moderation.resolver';
import { PreviewLearningTestLineageBlockImpactUseCase } from '../../application/use-cases/content-moderation/preview-learning-test-lineage-block-impact.use-case';
import { BlockLearningTestLineageUseCase } from '../../application/use-cases/content-moderation/block-learning-test-lineage.use-case';
import { LearningTestLineageModerationResolver } from '../../presentation/graphql/content-moderation/learning-test-lineage-moderation.resolver';
import { ResolveLearningModerationCaseUseCase } from '../../application/use-cases/content-moderation/resolve-learning-moderation-case.use-case';
import { DeleteBlockedLearningTestUseCase } from '../../application/use-cases/authoring/delete-blocked-learning-test.use-case';
import { PurgeLearningContentUseCase } from '../../application/use-cases/content-moderation/purge-learning-content.use-case';
import { SearchLearningOwnedTopicLibraryUseCase } from '../../application/use-cases/catalog/search-learning-owned-topic-library.use-case';

const authenticatedUser: AuthUser = {
  id: 'authenticated-owner',
  email: 'owner@example.test',
};

@Injectable()
class LearningTestJwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: 'learning-graphql-integration-secret',
    });
  }

  validate(_payload: unknown): AuthUser {
    return authenticatedUser;
  }
}

describe('Learning GraphQL operations', () => {
  let app: INestApplication;
  let origin: string;
  const createExecute: jest.MockedFunction<CreateLearningTestUseCase['execute']> = jest.fn();
  const getDraftExecute: jest.MockedFunction<GetLearningTestDraftUseCase['execute']> = jest.fn();
  const saveDraftExecute: jest.MockedFunction<SaveLearningTestDraftUseCase['execute']> = jest.fn();
  const publishTestExecute: jest.MockedFunction<PublishLearningTestUseCase['execute']> = jest.fn();
  const changeVisibilityExecute: jest.MockedFunction<
    ChangeLearningTestVisibilityUseCase['execute']
  > = jest.fn();
  const issueOpeningTicketExecute: jest.MockedFunction<
    IssueLearningTestOpeningTicketUseCase['execute']
  > = jest.fn();
  const openTestExecute: jest.MockedFunction<OpenLearningTestUseCase['execute']> = jest.fn();
  const issueSubmissionTicketExecute: jest.MockedFunction<
    IssueLearningTestSubmissionTicketUseCase['execute']
  > = jest.fn();
  const submitTestExecute: jest.MockedFunction<SubmitLearningTestUseCase['execute']> = jest.fn();
  const getResultExecute: jest.MockedFunction<GetLearningTestResultUseCase['execute']> = jest.fn();
  const latestResultExecute: jest.MockedFunction<GetLearningTestResultUseCase['latest']> =
    jest.fn();
  const createTopicExecute: jest.MockedFunction<CreateLearningTopicUseCase['execute']> = jest.fn();
  const getTopicDraftExecute: jest.MockedFunction<GetLearningTopicDraftUseCase['execute']> =
    jest.fn();
  const saveTopicDraftExecute: jest.MockedFunction<SaveLearningTopicDraftUseCase['execute']> =
    jest.fn();
  const copyTestToTopicExecute: jest.MockedFunction<CopyLearningTestToTopicUseCase['execute']> =
    jest.fn();
  const copyPublishedTopicExerciseExecute: jest.MockedFunction<
    CopyPublishedTopicExerciseToTopicUseCase['execute']
  > = jest.fn();
  const publishTopicExecute: jest.MockedFunction<PublishLearningTopicUseCase['execute']> =
    jest.fn();
  const removeTopicExerciseExecute: jest.MockedFunction<
    RemoveLearningTopicExerciseUseCase['execute']
  > = jest.fn();
  const restoreTopicExerciseExecute: jest.MockedFunction<
    RestoreLearningTopicExerciseUseCase['execute']
  > = jest.fn();
  const deleteLearningTopicExecute: jest.MockedFunction<DeleteLearningTopicUseCase['execute']> =
    jest.fn();
  const searchCopySourcesExecute: jest.MockedFunction<
    SearchLearningTestCopySourcesUseCase['execute']
  > = jest.fn();
  const changeTopicVisibilityExecute: jest.MockedFunction<
    ChangeLearningTopicVisibilityUseCase['execute']
  > = jest.fn();
  const issueTopicOpeningTicketExecute: jest.MockedFunction<
    IssueLearningTopicOpeningTicketUseCase['execute']
  > = jest.fn();
  const openTopicExecute: jest.MockedFunction<OpenLearningTopicUseCase['execute']> = jest.fn();
  const searchTopicCatalogExecute: jest.MockedFunction<
    SearchLearningTopicCatalogUseCase['execute']
  > = jest.fn();
  const searchTestCatalogExecute: jest.MockedFunction<SearchLearningTestCatalogUseCase['execute']> =
    jest.fn();
  const searchOwnedTestLibraryExecute: jest.MockedFunction<
    SearchLearningOwnedTestLibraryUseCase['execute']
  > = jest.fn();
  const issueTopicExerciseOpeningTicketExecute: jest.MockedFunction<
    IssueLearningTopicExerciseOpeningTicketUseCase['execute']
  > = jest.fn();
  const searchOwnedTopicsExecute: jest.MockedFunction<
    SearchLearningOwnedTopicLibraryUseCase['execute']
  > = jest.fn();
  const changePlatformRoleExecute: jest.MockedFunction<
    ManageLearningPlatformRoleUseCase['change']
  > = jest.fn();
  const revokePlatformRoleExecute: jest.MockedFunction<
    ManageLearningPlatformRoleUseCase['revoke']
  > = jest.fn();
  const listPlatformRolesExecute: jest.MockedFunction<ManageLearningPlatformRoleUseCase['list']> =
    jest.fn();
  const listPlatformAuditEventsExecute: jest.MockedFunction<
    ManageLearningPlatformRoleUseCase['listAuditEvents']
  > = jest.fn();
  const getMyPlatformRoleExecute: jest.MockedFunction<GetMyLearningPlatformRoleUseCase['execute']> =
    jest.fn();
  const reviewLearningTestExecute: jest.MockedFunction<ReviewLearningTestUseCase['execute']> =
    jest.fn();
  const reviewLearningTopicExecute: jest.MockedFunction<ReviewLearningTopicUseCase['execute']> =
    jest.fn();
  const previewLearningTestLineageExecute: jest.MockedFunction<
    PreviewLearningTestLineageBlockImpactUseCase['execute']
  > = jest.fn();
  const blockLearningTestLineageExecute: jest.MockedFunction<
    BlockLearningTestLineageUseCase['execute']
  > = jest.fn();
  const resolveLearningModerationCaseExecute: jest.MockedFunction<
    ResolveLearningModerationCaseUseCase['execute']
  > = jest.fn();
  const deleteBlockedLearningTestExecute: jest.MockedFunction<
    DeleteBlockedLearningTestUseCase['execute']
  > = jest.fn();
  const purgeLearningContentExecute: jest.MockedFunction<PurgeLearningContentUseCase['execute']> =
    jest.fn();
  const authoringTicketExecute: jest.MockedFunction<
    IssueLearningAuthoringTicketUseCase['execute']
  > = jest.fn();
  let accessToken: string;
  let tracker = 0;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot<ApolloDriverConfig>({
          driver: ApolloDriver,
          autoSchemaFile: true,
          playground: false,
          introspection: false,
          csrfPrevention: true,
          includeStacktraceInErrorResponses: false,
          context: ({ req, res }) => ({ req, res }),
        }),
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({ secret: 'learning-graphql-integration-secret' }),
        ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 10 }]),
      ],
      providers: [
        LearningTestResolver,
        LearningTopicResolver,
        LearningPlatformRoleResolver,
        LearningTestModerationResolver,
        LearningTopicModerationResolver,
        LearningTestLineageModerationResolver,
        {
          provide: SearchLearningTestCatalogUseCase,
          useValue: { execute: searchTestCatalogExecute },
        },
        {
          provide: SearchLearningOwnedTestLibraryUseCase,
          useValue: { execute: searchOwnedTestLibraryExecute },
        },
        {
          provide: IssueLearningAuthoringTicketUseCase,
          useValue: { execute: authoringTicketExecute },
        },
        LearningJsonScalar,
        GqlJwtAuthGuard,
        GqlOptionalJwtAuthGuard,
        GqlThrottlerGuard,
        LearningTestJwtStrategy,
        { provide: CreateLearningTestUseCase, useValue: { execute: createExecute } },
        { provide: GetLearningTestDraftUseCase, useValue: { execute: getDraftExecute } },
        { provide: SaveLearningTestDraftUseCase, useValue: { execute: saveDraftExecute } },
        { provide: PublishLearningTestUseCase, useValue: { execute: publishTestExecute } },
        {
          provide: ChangeLearningTestVisibilityUseCase,
          useValue: { execute: changeVisibilityExecute },
        },
        {
          provide: IssueLearningTestOpeningTicketUseCase,
          useValue: { execute: issueOpeningTicketExecute },
        },
        { provide: OpenLearningTestUseCase, useValue: { execute: openTestExecute } },
        {
          provide: IssueLearningTestSubmissionTicketUseCase,
          useValue: { execute: issueSubmissionTicketExecute },
        },
        { provide: SubmitLearningTestUseCase, useValue: { execute: submitTestExecute } },
        {
          provide: GetLearningTestResultUseCase,
          useValue: { execute: getResultExecute, latest: latestResultExecute },
        },
        { provide: CreateLearningTopicUseCase, useValue: { execute: createTopicExecute } },
        { provide: GetLearningTopicDraftUseCase, useValue: { execute: getTopicDraftExecute } },
        { provide: SaveLearningTopicDraftUseCase, useValue: { execute: saveTopicDraftExecute } },
        {
          provide: CopyLearningTestToTopicUseCase,
          useValue: { execute: copyTestToTopicExecute },
        },
        {
          provide: CopyPublishedTopicExerciseToTopicUseCase,
          useValue: { execute: copyPublishedTopicExerciseExecute },
        },
        { provide: PublishLearningTopicUseCase, useValue: { execute: publishTopicExecute } },
        {
          provide: RemoveLearningTopicExerciseUseCase,
          useValue: { execute: removeTopicExerciseExecute },
        },
        {
          provide: RestoreLearningTopicExerciseUseCase,
          useValue: { execute: restoreTopicExerciseExecute },
        },
        {
          provide: DeleteLearningTopicUseCase,
          useValue: { execute: deleteLearningTopicExecute },
        },
        {
          provide: SearchLearningTestCopySourcesUseCase,
          useValue: { execute: searchCopySourcesExecute },
        },
        {
          provide: ChangeLearningTopicVisibilityUseCase,
          useValue: { execute: changeTopicVisibilityExecute },
        },
        {
          provide: IssueLearningTopicOpeningTicketUseCase,
          useValue: { execute: issueTopicOpeningTicketExecute },
        },
        { provide: OpenLearningTopicUseCase, useValue: { execute: openTopicExecute } },
        {
          provide: SearchLearningTopicCatalogUseCase,
          useValue: { execute: searchTopicCatalogExecute },
        },
        {
          provide: IssueLearningTopicExerciseOpeningTicketUseCase,
          useValue: { execute: issueTopicExerciseOpeningTicketExecute },
        },
        {
          provide: SearchLearningOwnedTopicLibraryUseCase,
          useValue: { execute: searchOwnedTopicsExecute },
        },
        {
          provide: ManageLearningPlatformRoleUseCase,
          useValue: {
            list: listPlatformRolesExecute,
            listAuditEvents: listPlatformAuditEventsExecute,
            change: changePlatformRoleExecute,
            revoke: revokePlatformRoleExecute,
          },
        },
        {
          provide: GetMyLearningPlatformRoleUseCase,
          useValue: { execute: getMyPlatformRoleExecute },
        },
        { provide: ReviewLearningTestUseCase, useValue: { execute: reviewLearningTestExecute } },
        { provide: ReviewLearningTopicUseCase, useValue: { execute: reviewLearningTopicExecute } },
        {
          provide: PreviewLearningTestLineageBlockImpactUseCase,
          useValue: { execute: previewLearningTestLineageExecute },
        },
        {
          provide: BlockLearningTestLineageUseCase,
          useValue: { execute: blockLearningTestLineageExecute },
        },
        {
          provide: ResolveLearningModerationCaseUseCase,
          useValue: { execute: resolveLearningModerationCaseExecute },
        },
        {
          provide: DeleteBlockedLearningTestUseCase,
          useValue: { execute: deleteBlockedLearningTestExecute },
        },
        {
          provide: PurgeLearningContentUseCase,
          useValue: { execute: purgeLearningContentExecute },
        },
      ],
    }).compile();

    app = module.createNestApplication({ logger: false });
    app.useGlobalGuards(
      new CsrfOriginGuard(new ConfigService({ cors: { origins: ['https://trusted.test'] } })),
    );
    app.useGlobalFilters(
      new UnexpectedExceptionFilter(),
      new GraphqlAwarePrismaClientExceptionFilter(app.get(HttpAdapterHost).httpAdapter),
      new DomainExceptionFilter(),
      new HttpExceptionFilter(),
    );
    app.use(
      (
        req: import('express').Request,
        _res: import('express').Response,
        next: import('express').NextFunction,
      ) => {
        Object.defineProperty(req, 'ip', { value: `test-${tracker}`, configurable: true });
        next();
      },
    );
    accessToken = module.get(JwtService).sign({ sub: authenticatedUser.id });
    await app.listen(0, '127.0.0.1');
    origin = await app.getUrl();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    tracker += 1;
  });

  it('should_issue_a_submission_ticket_and_forward_the_whole_answer_snapshot', async () => {
    issueSubmissionTicketExecute.mockReturnValue({ ticket: 'submit-ticket' });
    const answers = [
      { questionId: 'q1', kind: 'SINGLE_CHOICE', selectedOptionId: 'a' },
      { questionId: 'q2', kind: 'TEXT', text: ' learner answer ' },
      { questionId: 'q3', kind: 'MULTIPLE_CHOICE', selectedOptionIds: ['a', 'c'] },
      {
        questionId: 'q4',
        kind: 'GAPS',
        gaps: [
          { gapId: 'typed-gap', mode: 'TEXT', text: 'will' },
          { gapId: 'select-gap', mode: 'SELECT', selectedOptionId: 'option-a' },
        ],
      },
      {
        questionId: 'q5',
        kind: 'MATCHING',
        pairs: [{ leftId: 'left-a', rightId: 'right-b' }],
      },
    ];

    const response = await execute(
      'mutation SubmitTicket($answers: LearningJSON!) { issueLearningTestSubmissionTicket(openingId: "opening-1", answers: $answers) { ticket } }',
      { answers },
      false,
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({
      data: { issueLearningTestSubmissionTicket: { ticket: 'submit-ticket' } },
    });
    expect(issueSubmissionTicketExecute).toHaveBeenCalledWith({
      openingId: 'opening-1',
      answers,
      actorUserId: undefined,
    });
  });

  it('should_read_a_guest_result_using_the_page_capability', async () => {
    getResultExecute.mockResolvedValue({
      attemptId: 'attempt-1',
      resultCapability: 'secret',
      submittedAt: new Date('2026-11-11T10:00:00Z'),
      expiresAt: new Date('2026-11-12T10:00:00Z'),
      content: { schemaVersion: 1, title: 'Test', description: '', groups: [] },
      score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
      questions: [],
    });

    const response = await execute(
      'mutation { learningTestResult(attemptId: "attempt-1", resultCapability: "secret") { attemptId score } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({
      data: {
        learningTestResult: {
          attemptId: 'attempt-1',
          score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
        },
      },
    });
    expect(getResultExecute).toHaveBeenCalledWith({
      attemptId: 'attempt-1',
      resultCapability: 'secret',
      actorUserId: undefined,
    });
  });

  it('should_forward_submission_without_requiring_authentication', async () => {
    const submittedAt = new Date('2026-11-11T10:00:00Z');
    submitTestExecute.mockResolvedValue({
      attemptId: 'attempt-2',
      resultCapability: 'result-secret',
      submittedAt,
      expiresAt: new Date('2026-11-12T10:00:00Z'),
      content: { schemaVersion: 1, title: 'Test', description: '', groups: [] },
      score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
      questions: [],
    });
    const answers = [
      { questionId: 'q1', kind: 'SINGLE_CHOICE', selectedOptionId: 'a' },
      { questionId: 'q2', kind: 'TEXT', text: ' learner answer ' },
      { questionId: 'q3', kind: 'MULTIPLE_CHOICE', selectedOptionIds: ['a', 'c'] },
    ];

    const response = await execute(
      'mutation Submit($answers: LearningJSON!) { submitLearningTest(openingId: "opening-2", ticket: "ticket", openingCapability: "opening-secret", answers: $answers) { attemptId resultCapability score } }',
      { answers },
      false,
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({
      data: {
        submitLearningTest: {
          attemptId: 'attempt-2',
          resultCapability: 'result-secret',
          score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
        },
      },
    });
    expect(submitTestExecute).toHaveBeenCalledWith({
      openingId: 'opening-2',
      ticket: 'ticket',
      openingCapability: 'opening-secret',
      answers,
      actorUserId: undefined,
    });
  });

  it('should_return_the_latest_result_only_for_the_authenticated_user', async () => {
    latestResultExecute.mockResolvedValue(null);

    const response = await execute(
      'query { latestLearningTestResult(testId: "test-1") { attemptId } }',
    );
    const guestResponse = await execute(
      'query { latestLearningTestResult(testId: "test-1") { attemptId } }',
      undefined,
      false,
    );

    expect(response.payload).toEqual({ data: { latestLearningTestResult: null } });
    expect(latestResultExecute).toHaveBeenCalledWith({
      testId: 'test-1',
      actorUserId: authenticatedUser.id,
    });
    expect(guestResponse.status).toBe(200);
    expect(JSON.stringify(guestResponse.payload)).toContain('UNAUTHORIZED');
  });

  async function execute(
    query: string,
    variables?: Record<string, unknown>,
    authenticated = true,
    extraHeaders: Record<string, string> = {},
  ) {
    const headers: Record<string, string> = { 'content-type': 'application/json', ...extraHeaders };
    if (authenticated) headers.authorization = `Bearer ${accessToken}`;

    const response = await fetch(`${origin}/graphql`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(5_000),
    });

    const payload: unknown = await response.json();
    return { status: response.status, payload };
  }

  it('should_require_authentication_before_reviewing_published_content', async () => {
    const response = await execute(
      'query { reviewLearningTest(testId: "test-1") { testId versionNumber } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('UNAUTHORIZED');
    expect(reviewLearningTestExecute).not.toHaveBeenCalled();
  });

  it('should_forward_authenticated_published_test_review_and_private_reason', async () => {
    reviewLearningTestExecute.mockResolvedValue({
      testId: 'test-1',
      versionNumber: 2,
      visibility: 'PRIVATE',
      isRestricted: false,
      content: { schemaVersion: 1, title: 'Private review', description: '', groups: [] },
    });

    const response = await execute(
      'query Review($reason: String) { reviewLearningTest(testId: "test-1", reason: $reason) { testId versionNumber visibility isRestricted content } }',
      { reason: 'Policy investigation' },
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('Private review');
    expect(reviewLearningTestExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      testId: 'test-1',
      reason: 'Policy investigation',
      requestId: expect.any(String),
    });
    expect(reviewLearningTestExecute.mock.calls[0]?.[0].requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu,
    );
  });

  it('should_require_authentication_before_reviewing_a_published_topic', async () => {
    const response = await execute(
      'query { reviewLearningTopic(topicId: "topic-1") { topicId versionNumber } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('UNAUTHORIZED');
    expect(reviewLearningTopicExecute).not.toHaveBeenCalled();
  });

  it('should_forward_authenticated_topic_review_and_private_reason', async () => {
    reviewLearningTopicExecute.mockResolvedValue({
      topicId: 'topic-1',
      versionNumber: 4,
      visibility: 'PRIVATE',
      isRestricted: false,
      content: {
        schemaVersion: 1,
        title: 'Private topic',
        description: '',
        englishLevel: null,
        materials: { schemaVersion: 1, type: 'doc', content: [] },
      },
      exercises: [],
    });

    const response = await execute(
      'query ReviewTopic($reason: String) { reviewLearningTopic(topicId: "topic-1", reason: $reason) { topicId versionNumber visibility isRestricted content exercises { testId versionNumber isRestricted content } } }',
      { reason: 'Policy investigation' },
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('Private topic');
    expect(reviewLearningTopicExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      topicId: 'topic-1',
      reason: 'Policy investigation',
      requestId: expect.any(String),
    });
  });

  it('should_forward_an_authenticated_bounded_lineage_impact_preview', async () => {
    previewLearningTestLineageExecute.mockResolvedValue({
      rootLineageId: 'lineage-root-1',
      scopeRevision: 9,
      totalTestCount: 1,
      blockedTestCount: 1,
      entries: [
        {
          testId: 'test-1',
          title: 'Source test',
          authorUserId: 'owner-1',
          visibility: 'PUBLIC',
          isRestricted: false,
        },
      ],
      hasNextPage: false,
      endCursor: 'test-1',
    });

    const response = await execute(
      'query($reason: String) { previewLearningTestLineageBlockImpact(testId: "test-1", first: 20, reason: $reason) { rootLineageId scopeRevision totalTestCount blockedTestCount hasNextPage endCursor entries { testId title authorUserId visibility isRestricted } } }',
      { reason: 'Review private descendants' },
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('Source test');
    expect(JSON.stringify(response.payload)).toContain('"blockedTestCount":1');
    expect(previewLearningTestLineageExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      testId: 'test-1',
      afterTestId: null,
      first: 20,
      reason: 'Review private descendants',
      requestId: expect.any(String),
    });
  });

  it('should_require_authentication_before_previewing_lineage_impact', async () => {
    const response = await execute(
      'query { previewLearningTestLineageBlockImpact(testId: "test-1") { rootLineageId } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('UNAUTHORIZED');
    expect(previewLearningTestLineageExecute).not.toHaveBeenCalled();
  });

  it('should_forward_an_authenticated_confirmed_lineage_block', async () => {
    blockLearningTestLineageExecute.mockResolvedValue({
      caseId: 'case-1',
      rootLineageId: 'lineage-root-1',
      scopeRevision: 9,
      affectedTestCount: 3,
    });

    const response = await execute(
      'mutation($reason: String!, $idempotencyKey: String!) { blockLearningTestLineage(testId: "test-1", expectedScopeRevision: 9, reason: $reason, confirmation: "CONFIRM_LEARNING_LINEAGE_BLOCK", idempotencyKey: $idempotencyKey) { caseId rootLineageId scopeRevision affectedTestCount } }',
      {
        reason: 'Policy violation confirmed',
        idempotencyKey: 'fa323cf9-c5bb-4386-9887-2b1a9f39381e',
      },
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('lineage-root-1');
    expect(blockLearningTestLineageExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      testId: 'test-1',
      expectedScopeRevision: 9,
      reason: 'Policy violation confirmed',
      confirmation: 'CONFIRM_LEARNING_LINEAGE_BLOCK',
      idempotencyKey: 'fa323cf9-c5bb-4386-9887-2b1a9f39381e',
      requestId: expect.any(String),
    });
  });

  it('should_require_authentication_before_blocking_a_lineage', async () => {
    const response = await execute(
      'mutation { blockLearningTestLineage(testId: "test-1", expectedScopeRevision: 9, reason: "Policy violation confirmed", confirmation: "CONFIRM_LEARNING_LINEAGE_BLOCK", idempotencyKey: "fa323cf9-c5bb-4386-9887-2b1a9f39381e") { caseId } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('UNAUTHORIZED');
    expect(blockLearningTestLineageExecute).not.toHaveBeenCalled();
  });

  it('should_forward_an_authenticated_confirmed_moderation_case_resolution', async () => {
    resolveLearningModerationCaseExecute.mockResolvedValue({
      caseId: 'case-1',
      state: 'CLOSED',
      closedAt: new Date('2026-12-08T12:00:00.000Z'),
      evidenceExpiresAt: new Date('2027-01-07T12:00:00.000Z'),
      liftedTestRestrictionCount: 2,
      liftedTopicRestrictionCount: 1,
    });

    const response = await execute(
      'mutation($reason: String!, $idempotencyKey: String!) { resolveLearningModerationCase(caseId: "case-1", reason: $reason, confirmation: "CONFIRM_LEARNING_MODERATION_CASE_RESOLUTION", idempotencyKey: $idempotencyKey) { caseId state liftedTestRestrictionCount liftedTopicRestrictionCount } }',
      {
        reason: 'Evidence reviewed and restriction no longer applies',
        idempotencyKey: 'f9bd4ccf-f33c-46dc-b9b0-143224d9d4d5',
      },
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('"state":"CLOSED"');
    expect(resolveLearningModerationCaseExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      caseId: 'case-1',
      reason: 'Evidence reviewed and restriction no longer applies',
      confirmation: 'CONFIRM_LEARNING_MODERATION_CASE_RESOLUTION',
      idempotencyKey: 'f9bd4ccf-f33c-46dc-b9b0-143224d9d4d5',
      requestId: expect.any(String),
    });
  });

  it('should_require_authentication_before_resolving_a_moderation_case', async () => {
    const response = await execute(
      'mutation { resolveLearningModerationCase(caseId: "case-1", reason: "Evidence reviewed and restriction no longer applies", confirmation: "CONFIRM_LEARNING_MODERATION_CASE_RESOLUTION", idempotencyKey: "f9bd4ccf-f33c-46dc-b9b0-143224d9d4d5") { caseId } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('UNAUTHORIZED');
    expect(resolveLearningModerationCaseExecute).not.toHaveBeenCalled();
  });

  it('should_forward_an_authenticated_confirmed_content_purge', async () => {
    purgeLearningContentExecute.mockResolvedValue({
      targetKind: 'TOPIC',
      targetId: 'topic-1',
      purgedAt: new Date('2026-12-12T12:00:00.000Z'),
      purgedTestCount: 2,
      deletedAttemptCount: 5,
    });

    const response = await execute(
      'mutation($reason: String!, $idempotencyKey: String!) { purgeLearningContent(targetKind: "TOPIC", targetId: "topic-1", reason: $reason, confirmation: "CONFIRM_LEARNING_CONTENT_PERMANENT_DELETION", idempotencyKey: $idempotencyKey) { targetKind targetId purgedTestCount deletedAttemptCount } }',
      {
        reason: 'Illegal content confirmed by legal review',
        idempotencyKey: '0f8c6a8e-34b4-4b5e-9d3f-7f1f1d1c2b3a',
      },
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('"deletedAttemptCount":5');
    expect(purgeLearningContentExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      targetKind: 'TOPIC',
      targetId: 'topic-1',
      reason: 'Illegal content confirmed by legal review',
      confirmation: 'CONFIRM_LEARNING_CONTENT_PERMANENT_DELETION',
      idempotencyKey: '0f8c6a8e-34b4-4b5e-9d3f-7f1f1d1c2b3a',
      requestId: expect.any(String),
    });
  });

  it('should_require_authentication_before_purging_content', async () => {
    const response = await execute(
      'mutation { purgeLearningContent(targetKind: "TEST", targetId: "test-1", reason: "Illegal content confirmed by legal review", confirmation: "CONFIRM_LEARNING_CONTENT_PERMANENT_DELETION", idempotencyKey: "0f8c6a8e-34b4-4b5e-9d3f-7f1f1d1c2b3a") { targetId } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('UNAUTHORIZED');
    expect(purgeLearningContentExecute).not.toHaveBeenCalled();
  });

  it('should_create_a_test_using_the_authenticated_user_from_context', async () => {
    createExecute.mockResolvedValue({ testId: 'test-1', revision: 0 });

    const response = await execute(`mutation { createLearningTest { testId revision } }`);

    expect(response.status).toBe(200);
    expect(
      z
        .object({
          data: z.object({
            createLearningTest: z.object({ testId: z.string(), revision: z.number() }),
          }),
        })
        .parse(response.payload),
    ).toEqual({ data: { createLearningTest: { testId: 'test-1', revision: 0 } } });
    expect(createExecute).toHaveBeenCalledWith({ actorUserId: authenticatedUser.id });
  });

  it('should_require_authentication_for_platform_role_management', async () => {
    const response = await execute(
      'mutation { changeLearningPlatformRole(targetUserId: "user-2", role: MODERATOR, expectedRevision: null, reason: "Approved moderator appointment", confirmation: "CONFIRM_PLATFORM_ROLE_CHANGE", idempotencyKey: "fa323cf9-c5bb-4386-9887-2b1a9f39381e") { targetUserId role revision changed } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('UNAUTHORIZED');
    expect(changePlatformRoleExecute).not.toHaveBeenCalled();
  });

  it.each(['MODERATOR', 'SENIOR_MODERATOR', 'PLATFORM_ADMIN'] as const)(
    'should_return_the_%s_role_of_the_signed_in_user',
    async (role) => {
      getMyPlatformRoleExecute.mockResolvedValue({ role });

      const response = await execute('query { myLearningPlatformRole }');

      expect(response.status).toBe(200);
      expect(response.payload).toEqual({ data: { myLearningPlatformRole: role } });
      expect(getMyPlatformRoleExecute).toHaveBeenCalledWith({
        actorUserId: authenticatedUser.id,
      });
    },
  );

  it('should_return_null_when_the_signed_in_user_has_no_platform_role', async () => {
    getMyPlatformRoleExecute.mockResolvedValue({ role: null });

    const response = await execute('query { myLearningPlatformRole }');

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({ data: { myLearningPlatformRole: null } });
  });

  it('should_require_authentication_to_read_my_platform_role', async () => {
    const response = await execute('query { myLearningPlatformRole }', undefined, false);

    expect(response.status).toBe(200);
    expect(
      z
        .object({ errors: z.array(z.object({ extensions: z.object({ code: z.string() }) })) })
        .parse(response.payload).errors[0]?.extensions.code,
    ).toBe('UNAUTHORIZED');
    expect(getMyPlatformRoleExecute).not.toHaveBeenCalled();
  });

  it('should_require_authentication_to_list_platform_role_assignments', async () => {
    const response = await execute(
      'query { learningPlatformRoleAssignments(first: 20) { assignments { userId role revision } endCursor hasNextPage } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('UNAUTHORIZED');
    expect(listPlatformRolesExecute).not.toHaveBeenCalled();
  });

  it('should_forward_a_bounded_role_assignment_page_for_the_authenticated_admin', async () => {
    listPlatformRolesExecute.mockResolvedValue({
      assignments: [{ userId: 'user-2', role: 'MODERATOR', revision: 3 }],
      endCursor: 'user-2',
      hasNextPage: false,
    });
    const response = await execute(
      'query { learningPlatformRoleAssignments(first: 20) { assignments { userId role revision } endCursor hasNextPage } }',
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({
      data: {
        learningPlatformRoleAssignments: {
          assignments: [{ userId: 'user-2', role: 'MODERATOR', revision: 3 }],
          endCursor: 'user-2',
          hasNextPage: false,
        },
      },
    });
    expect(listPlatformRolesExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      first: 20,
      afterUserId: null,
    });
  });

  it('should_require_authentication_to_list_platform_audit_events', async () => {
    const response = await execute(
      'query { learningPlatformAuditEvents(first: 20) { events { id action targetId reason } endCursor hasNextPage } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('UNAUTHORIZED');
    expect(listPlatformAuditEventsExecute).not.toHaveBeenCalled();
  });

  it('should_forward_a_bounded_audit_event_page_for_the_authenticated_user', async () => {
    const occurredAt = new Date('2026-12-09T10:00:00.000Z');
    const expiresAt = new Date('2027-12-09T10:00:00.000Z');
    listPlatformAuditEventsExecute.mockResolvedValue({
      events: [
        {
          id: 'event-1',
          actorKey: 'user:deleted-account-key',
          action: 'PLATFORM_ROLE_ASSIGNED',
          targetKind: 'USER',
          targetId: 'user-2',
          reason: 'Approved moderator appointment',
          occurredAt,
          expiresAt,
          caseId: null,
        },
        {
          id: 'event-2',
          actorKey: 'user:senior-moderator',
          action: 'MODERATION_LINEAGE_BLOCKED',
          targetKind: 'TEST_LINEAGE',
          targetId: 'lineage-root',
          reason: 'Policy violation confirmed',
          occurredAt,
          expiresAt,
          caseId: 'case-1',
        },
      ],
      endCursor: 'event-1',
      hasNextPage: false,
    });
    const response = await execute(
      'query { learningPlatformAuditEvents(first: 20) { events { id actorKey action targetKind targetId reason occurredAt expiresAt caseId } endCursor hasNextPage } }',
    );

    expect(response.status).toBe(200);
    expect(response.payload).toMatchObject({
      data: {
        learningPlatformAuditEvents: {
          events: [
            {
              id: 'event-1',
              actorKey: 'user:deleted-account-key',
              action: 'PLATFORM_ROLE_ASSIGNED',
              targetKind: 'USER',
              targetId: 'user-2',
              reason: 'Approved moderator appointment',
              occurredAt: occurredAt.toISOString(),
              expiresAt: expiresAt.toISOString(),
              caseId: null,
            },
            {
              id: 'event-2',
              action: 'MODERATION_LINEAGE_BLOCKED',
              targetKind: 'TEST_LINEAGE',
              targetId: 'lineage-root',
              caseId: 'case-1',
            },
          ],
          endCursor: 'event-1',
          hasNextPage: false,
        },
      },
    });
    expect(listPlatformAuditEventsExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      first: 20,
      afterCursor: null,
    });
  });

  it('should_forward_confirmed_role_management_with_authenticated_actor_and_request_id', async () => {
    changePlatformRoleExecute.mockResolvedValue({ role: 'MODERATOR', revision: 0, changed: true });
    const response = await execute(
      'mutation { changeLearningPlatformRole(targetUserId: "user-2", role: MODERATOR, expectedRevision: null, reason: "Approved moderator appointment", confirmation: "CONFIRM_PLATFORM_ROLE_CHANGE", idempotencyKey: "fa323cf9-c5bb-4386-9887-2b1a9f39381e") { targetUserId role revision changed } }',
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({
      data: {
        changeLearningPlatformRole: {
          targetUserId: 'user-2',
          role: 'MODERATOR',
          revision: 0,
          changed: true,
        },
      },
    });
    expect(changePlatformRoleExecute).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: authenticatedUser.id,
        targetUserId: 'user-2',
        role: 'MODERATOR',
        expectedRevision: null,
        reason: 'Approved moderator appointment',
        confirmation: 'CONFIRM_PLATFORM_ROLE_CHANGE',
        idempotencyKey: 'fa323cf9-c5bb-4386-9887-2b1a9f39381e',
        requestId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      }),
    );
  });

  it('should_expose_the_owned_topic_library_query', async () => {
    const publishedAt = new Date('2026-12-01T00:00:00.000Z');
    const updatedAt = new Date('2026-12-03T12:00:00.000Z');
    searchOwnedTopicsExecute.mockResolvedValue({
      items: [
        {
          topicId: 'topic-owned',
          title: 'Future forms',
          description: 'Grammar guide',
          englishLevel: 'B1',
          visibility: 'PRIVATE',
          publishedAt,
          updatedAt,
          pageOpenCount: 4,
        },
      ],
      totalCount: 1,
      page: 2,
      pageSize: 10,
    });
    const response = await execute(
      'query { learningOwnedTopicLibrary(page: 2, pageSize: 10) { items { topicId title description englishLevel visibility publishedAt updatedAt pageOpenCount } totalCount page pageSize } }',
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({
      data: {
        learningOwnedTopicLibrary: {
          items: [
            {
              topicId: 'topic-owned',
              title: 'Future forms',
              description: 'Grammar guide',
              englishLevel: 'B1',
              visibility: 'PRIVATE',
              publishedAt: publishedAt.toISOString(),
              updatedAt: updatedAt.toISOString(),
              pageOpenCount: 4,
            },
          ],
          totalCount: 1,
          page: 2,
          pageSize: 10,
        },
      },
    });
    expect(searchOwnedTopicsExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      page: 2,
      pageSize: 10,
    });
  });

  it('should_require_authentication_to_read_owned_topics', async () => {
    const response = await execute(
      'query { learningOwnedTopicLibrary { totalCount } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('UNAUTHORIZED');
    expect(searchOwnedTopicsExecute).not.toHaveBeenCalled();
  });

  it('should_create_a_topic_using_the_authenticated_user_from_context', async () => {
    createTopicExecute.mockResolvedValue({ topicId: 'topic-1', revision: 0 });

    const operationId = '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7';
    const response = await execute(
      `mutation { createLearningTopic(operationId: "${operationId}") { topicId revision } }`,
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({
      data: { createLearningTopic: { topicId: 'topic-1', revision: 0 } },
    });
    expect(createTopicExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      operationId,
    });
  });

  it('should_search_copyable_tests_with_authenticated_identity_and_filters', async () => {
    searchCopySourcesExecute.mockResolvedValue({
      items: [
        {
          testId: 'public-test',
          snapshot: 'PUBLISHED',
          revision: 2,
          title: 'Future forms',
          description: 'Predictions and plans',
          englishLevel: 'B1',
          isOwnedByActor: false,
        },
      ],
      totalCount: 1,
      page: 2,
      pageSize: 10,
    });

    const response = await execute(
      'query CopySources($search: String!, $englishLevel: LearningTestCopySourceEnglishLevelFilter, $sort: LearningTestCopySourceSort!, $page: Int!, $pageSize: Int!) { learningTestCopySources(search: $search, englishLevel: $englishLevel, sort: $sort, page: $page, pageSize: $pageSize) { items { testId snapshot revision title description englishLevel isOwnedByActor } totalCount page pageSize } }',
      {
        search: 'future',
        englishLevel: 'B1',
        sort: 'TITLE',
        page: 2,
        pageSize: 10,
      },
    );

    expect(response.payload).toEqual({
      data: {
        learningTestCopySources: {
          items: [
            {
              testId: 'public-test',
              snapshot: 'PUBLISHED',
              revision: 2,
              title: 'Future forms',
              description: 'Predictions and plans',
              englishLevel: 'B1',
              isOwnedByActor: false,
            },
          ],
          totalCount: 1,
          page: 2,
          pageSize: 10,
        },
      },
    });
    expect(searchCopySourcesExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      search: 'future',
      englishLevel: 'B1',
      sort: 'TITLE',
      page: 2,
      pageSize: 10,
    });
  });

  it('should_search_the_public_topic_catalog_without_authentication', async () => {
    const publishedAt = new Date('2026-12-01T12:30:00.000Z');
    searchTopicCatalogExecute.mockResolvedValue({
      items: [
        {
          topicId: 'public-topic',
          title: 'Future forms',
          description: 'Predictions and plans',
          englishLevel: 'B1',
          publishedAt,
          pageOpenCount: 17,
        },
      ],
      totalCount: 1,
      page: 2,
      pageSize: 10,
    });

    const response = await execute(
      'query TopicCatalog($search: String!, $englishLevel: LearningTopicCatalogEnglishLevelFilter, $sort: LearningTopicCatalogSort!, $page: Int!, $pageSize: Int!) { learningTopicCatalog(search: $search, englishLevel: $englishLevel, sort: $sort, page: $page, pageSize: $pageSize) { items { topicId title description englishLevel publishedAt pageOpenCount } totalCount page pageSize } }',
      { search: 'plans', englishLevel: 'B1', sort: 'MOST_VIEWED', page: 2, pageSize: 10 },
      false,
    );

    expect(response.payload).toEqual({
      data: {
        learningTopicCatalog: {
          items: [
            {
              topicId: 'public-topic',
              title: 'Future forms',
              description: 'Predictions and plans',
              englishLevel: 'B1',
              publishedAt: publishedAt.toISOString(),
              pageOpenCount: 17,
            },
          ],
          totalCount: 1,
          page: 2,
          pageSize: 10,
        },
      },
    });
    expect(searchTopicCatalogExecute).toHaveBeenCalledWith({
      search: 'plans',
      englishLevel: 'B1',
      sort: 'MOST_VIEWED',
      page: 2,
      pageSize: 10,
    });
  });

  it('should_search_the_public_standalone_test_catalog_without_authentication', async () => {
    const publishedAt = new Date('2026-12-02T12:30:00.000Z');
    searchTestCatalogExecute.mockResolvedValue({
      items: [
        {
          testId: 'public-test',
          title: 'Future forms',
          description: 'Predictions and plans',
          englishLevel: 'B1',
          publishedAt,
          pageOpenCount: 23,
        },
      ],
      totalCount: 1,
      page: 2,
      pageSize: 10,
    });

    const response = await execute(
      'query TestCatalog($search: String!, $englishLevel: LearningTestCatalogEnglishLevelFilter, $sort: LearningTestCatalogSort!, $page: Int!, $pageSize: Int!) { learningTestCatalog(search: $search, englishLevel: $englishLevel, sort: $sort, page: $page, pageSize: $pageSize) { items { testId title description englishLevel publishedAt pageOpenCount } totalCount page pageSize } }',
      { search: 'plans', englishLevel: 'B1', sort: 'MOST_VIEWED', page: 2, pageSize: 10 },
      false,
    );

    expect(response.payload).toEqual({
      data: {
        learningTestCatalog: {
          items: [
            {
              testId: 'public-test',
              title: 'Future forms',
              description: 'Predictions and plans',
              englishLevel: 'B1',
              publishedAt: publishedAt.toISOString(),
              pageOpenCount: 23,
            },
          ],
          totalCount: 1,
          page: 2,
          pageSize: 10,
        },
      },
    });
    expect(searchTestCatalogExecute).toHaveBeenCalledWith({
      search: 'plans',
      englishLevel: 'B1',
      sort: 'MOST_VIEWED',
      page: 2,
      pageSize: 10,
    });
  });

  it('should_require_authentication_to_search_copyable_tests', async () => {
    const response = await execute(
      'query { learningTestCopySources { totalCount } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(response.payload)).toContain('UNAUTHORIZED');
    expect(searchCopySourcesExecute).not.toHaveBeenCalled();
  });

  it('should_return_only_the_authenticated_users_test_library', async () => {
    const updatedAt = new Date('2026-12-03T12:00:00.000Z');
    searchOwnedTestLibraryExecute.mockResolvedValue({
      items: [
        {
          testId: 'owned-draft',
          title: 'My draft',
          description: 'Private author metadata',
          englishLevel: null,
          visibility: 'PRIVATE',
          publishedAt: null,
          updatedAt,
          pageOpenCount: 0,
        },
      ],
      totalCount: 1,
      page: 1,
      pageSize: 20,
    });

    const response = await execute(
      'query { learningOwnedTestLibrary { items { testId title description englishLevel visibility publishedAt updatedAt pageOpenCount } totalCount page pageSize } }',
    );
    const guestResponse = await execute(
      'query { learningOwnedTestLibrary { totalCount } }',
      undefined,
      false,
    );

    expect(response.payload).toEqual({
      data: {
        learningOwnedTestLibrary: {
          items: [
            {
              testId: 'owned-draft',
              title: 'My draft',
              description: 'Private author metadata',
              englishLevel: null,
              visibility: 'PRIVATE',
              publishedAt: null,
              updatedAt: updatedAt.toISOString(),
              pageOpenCount: 0,
            },
          ],
          totalCount: 1,
          page: 1,
          pageSize: 20,
        },
      },
    });
    expect(guestResponse.status).toBe(200);
    expect(JSON.stringify(guestResponse.payload)).toContain('UNAUTHORIZED');
    expect(searchOwnedTestLibraryExecute).toHaveBeenCalledTimes(1);
    expect(searchOwnedTestLibraryExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      page: 1,
      pageSize: 20,
    });
  });

  it('should_read_a_topic_draft_for_the_authenticated_user', async () => {
    const draft = {
      topicId: 'topic-2',
      revision: 3,
      accessRevision: 0,
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      content: {
        schemaVersion: 1,
        title: 'Future forms',
        description: 'Grammar guide',
        englishLevel: 'B1',
        materials: { schemaVersion: 1, type: 'doc', content: [] },
      },
      exercises: [
        {
          testId: 'test-2',
          title: 'Future forms practice',
          draftPosition: 0,
          publishedPosition: null,
          status: LEARNING_TOPIC_DRAFT_EXERCISE_STATUS.AVAILABLE,
        },
      ],
    } as const;
    getTopicDraftExecute.mockResolvedValue(draft);

    const response = await execute(
      'query ReadTopicDraft($topicId: ID!) { learningTopicDraft(topicId: $topicId) { topicId revision accessRevision visibility content exercises { testId title draftPosition publishedPosition status } } }',
      { topicId: 'topic-2' },
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({ data: { learningTopicDraft: draft } });
    expect(getTopicDraftExecute).toHaveBeenCalledWith({
      topicId: 'topic-2',
      actorUserId: authenticatedUser.id,
    });
  });

  it('should_save_a_topic_draft_with_the_authenticated_user_and_expected_revision', async () => {
    saveTopicDraftExecute.mockResolvedValue({ topicId: 'topic-3', revision: 4 });
    const content = {
      schemaVersion: 1,
      title: 'Future forms',
      description: 'Grammar guide',
      englishLevel: 'B1',
      materials: { schemaVersion: 1, type: 'doc', content: [] },
    };

    const response = await execute(
      'mutation SaveTopicDraft($topicId: ID!, $expectedRevision: Int!, $content: LearningJSON!, $exerciseOrder: [ID!]) { saveLearningTopicDraft(topicId: $topicId, expectedRevision: $expectedRevision, content: $content, exerciseOrder: $exerciseOrder) { topicId revision } }',
      { topicId: 'topic-3', expectedRevision: 3, content, exerciseOrder: ['test-2', 'test-1'] },
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({
      data: { saveLearningTopicDraft: { topicId: 'topic-3', revision: 4 } },
    });
    expect(saveTopicDraftExecute).toHaveBeenCalledWith({
      topicId: 'topic-3',
      actorUserId: authenticatedUser.id,
      expectedRevision: 3,
      content,
      exerciseOrder: ['test-2', 'test-1'],
    });
  });

  it('should_keep_saving_topic_drafts_without_an_exercise_order_argument', async () => {
    saveTopicDraftExecute.mockResolvedValue({ topicId: 'topic-3', revision: 4 });
    const content = {
      schemaVersion: 1,
      title: 'Future forms',
      description: 'Grammar guide',
      englishLevel: 'B1',
      materials: { schemaVersion: 1, type: 'doc', content: [] },
    };

    const response = await execute(
      'mutation SaveTopicDraft($topicId: ID!, $expectedRevision: Int!, $content: LearningJSON!) { saveLearningTopicDraft(topicId: $topicId, expectedRevision: $expectedRevision, content: $content) { topicId revision } }',
      { topicId: 'topic-3', expectedRevision: 3, content },
    );

    expect(response.status).toBe(200);
    expect(saveTopicDraftExecute).toHaveBeenCalledWith({
      topicId: 'topic-3',
      actorUserId: authenticatedUser.id,
      expectedRevision: 3,
      content,
      exerciseOrder: undefined,
    });
  });

  it('should_copy_a_test_snapshot_to_the_authenticated_user_topic', async () => {
    copyTestToTopicExecute.mockResolvedValue({
      topicId: 'topic-5',
      testId: 'copy-5',
      revision: 6,
    });
    const operationId = '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7';
    const response = await execute(
      'mutation CopyTest($topicId: ID!, $sourceTestId: ID!, $sourceSnapshot: LearningTestCopySnapshot!, $expectedSourceRevision: Int!, $expectedTopicRevision: Int!, $operationId: String!) { copyLearningTestToTopic(topicId: $topicId, sourceTestId: $sourceTestId, sourceSnapshot: $sourceSnapshot, expectedSourceRevision: $expectedSourceRevision, expectedTopicRevision: $expectedTopicRevision, operationId: $operationId) { topicId testId revision } }',
      {
        topicId: 'topic-5',
        sourceTestId: 'test-5',
        sourceSnapshot: 'PUBLISHED',
        expectedSourceRevision: 2,
        expectedTopicRevision: 5,
        operationId,
      },
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({
      data: { copyLearningTestToTopic: { topicId: 'topic-5', testId: 'copy-5', revision: 6 } },
    });
    expect(copyTestToTopicExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      topicId: 'topic-5',
      sourceTestId: 'test-5',
      sourceSnapshot: 'PUBLISHED',
      expectedSourceRevision: 2,
      expectedTopicRevision: 5,
      operationId,
    });
  });

  it('should_copy_a_selected_public_topic_exercise_to_the_authenticated_destination', async () => {
    copyPublishedTopicExerciseExecute.mockResolvedValue({
      topicId: 'destination-1',
      testId: 'copy-1',
      revision: 6,
    });
    const operationId = '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7';
    const response = await execute(
      'mutation CopyTopicExercise($destinationTopicId: ID!, $sourceTopicId: ID!, $sourceTopicVersion: Int!, $sourceTestId: ID!, $expectedDestinationRevision: Int!, $operationId: String!) { copyPublishedTopicExerciseToTopic(destinationTopicId: $destinationTopicId, sourceTopicId: $sourceTopicId, sourceTopicVersion: $sourceTopicVersion, sourceTestId: $sourceTestId, expectedDestinationRevision: $expectedDestinationRevision, operationId: $operationId) { topicId testId revision } }',
      {
        destinationTopicId: 'destination-1',
        sourceTopicId: 'source-topic-1',
        sourceTopicVersion: 2,
        sourceTestId: 'exercise-1',
        expectedDestinationRevision: 5,
        operationId,
      },
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({
      data: {
        copyPublishedTopicExerciseToTopic: {
          topicId: 'destination-1',
          testId: 'copy-1',
          revision: 6,
        },
      },
    });
    expect(copyPublishedTopicExerciseExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      destinationTopicId: 'destination-1',
      sourceTopicId: 'source-topic-1',
      sourceTopicVersion: 2,
      sourceTestId: 'exercise-1',
      expectedDestinationRevision: 5,
      operationId,
    });
  });

  it('should_remove_a_topic_exercise_with_the_authenticated_owner_and_revision', async () => {
    removeTopicExerciseExecute.mockResolvedValue({
      topicId: 'topic-6',
      testId: 'test-6',
      revision: 8,
      result: LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.KEPT_PRIVATE,
    });
    const operationId = '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7';
    const response = await execute(
      'mutation RemoveExercise($topicId: ID!, $testId: ID!, $expectedRevision: Int!, $choice: LearningTopicExerciseRemovalChoice!, $operationId: String!) { removeLearningTopicExercise(topicId: $topicId, testId: $testId, expectedRevision: $expectedRevision, choice: $choice, operationId: $operationId) { topicId testId revision result } }',
      {
        topicId: 'topic-6',
        testId: 'test-6',
        expectedRevision: 7,
        choice: LEARNING_TOPIC_EXERCISE_REMOVAL.KEEP_PRIVATE,
        operationId,
      },
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({
      data: {
        removeLearningTopicExercise: {
          topicId: 'topic-6',
          testId: 'test-6',
          revision: 8,
          result: LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.KEPT_PRIVATE,
        },
      },
    });
    expect(removeTopicExerciseExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      topicId: 'topic-6',
      testId: 'test-6',
      expectedRevision: 7,
      choice: LEARNING_TOPIC_EXERCISE_REMOVAL.KEEP_PRIVATE,
      operationId,
    });
  });

  it('should_restore_a_topic_exercise_with_the_authenticated_owner_and_revision', async () => {
    restoreTopicExerciseExecute.mockResolvedValue({
      topicId: 'topic-6',
      testId: 'test-6',
      revision: 9,
    });
    const operationId = '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7';
    const response = await execute(
      'mutation RestoreExercise($topicId: ID!, $testId: ID!, $expectedRevision: Int!, $operationId: String!) { restoreLearningTopicExercise(topicId: $topicId, testId: $testId, expectedRevision: $expectedRevision, operationId: $operationId) { topicId testId revision } }',
      {
        topicId: 'topic-6',
        testId: 'test-6',
        expectedRevision: 8,
        operationId,
      },
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({
      data: {
        restoreLearningTopicExercise: {
          topicId: 'topic-6',
          testId: 'test-6',
          revision: 9,
        },
      },
    });
    expect(restoreTopicExerciseExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      topicId: 'topic-6',
      testId: 'test-6',
      expectedRevision: 8,
      operationId,
    });
  });

  it('should_forward_a_confirmed_topic_deletion_choice_for_the_authenticated_owner', async () => {
    const operationId = '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7';
    const deletedAt = new Date('2026-12-08T10:00:00.000Z');
    deleteLearningTopicExecute.mockResolvedValue({
      topicId: 'topic-6',
      deletedAt,
      detachedExerciseCount: 2,
      deletedExerciseCount: 2,
    });
    const response = await execute(
      'mutation DeleteTopic($topicId: ID!, $expectedRevision: Int!, $choice: LearningTopicDeletionChoice!, $operationId: String!) { deleteLearningTopic(topicId: $topicId, expectedRevision: $expectedRevision, choice: $choice, operationId: $operationId) { topicId deletedAt detachedExerciseCount deletedExerciseCount } }',
      {
        topicId: 'topic-6',
        expectedRevision: 3,
        choice: 'DELETE',
        operationId,
      },
    );

    expect(response.payload).toEqual({
      data: {
        deleteLearningTopic: {
          topicId: 'topic-6',
          deletedAt: '2026-12-08T10:00:00.000Z',
          detachedExerciseCount: 2,
          deletedExerciseCount: 2,
        },
      },
    });
    expect(deleteLearningTopicExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      topicId: 'topic-6',
      expectedRevision: 3,
      choice: 'DELETE',
      operationId,
    });
  });

  it('should_require_authentication_before_deleting_a_topic', async () => {
    const response = await execute(
      'mutation { deleteLearningTopic(topicId: "topic-6", expectedRevision: 3, choice: KEEP_PRIVATE, operationId: "4f7d4fd3-25f1-45f3-8c85-05b99061e2d7") { topicId } }',
      undefined,
      false,
    );

    expect(JSON.stringify(response.payload)).toContain('UNAUTHORIZED');
    expect(deleteLearningTopicExecute).not.toHaveBeenCalled();
  });

  it('should_publish_a_topic_with_the_authenticated_user_and_expected_revision', async () => {
    publishTopicExecute.mockResolvedValue({ topicId: 'topic-4', versionNumber: 1 });

    const response = await execute(
      'mutation PublishTopic($topicId: ID!, $expectedRevision: Int!) { publishLearningTopic(topicId: $topicId, expectedRevision: $expectedRevision, ticket: "signed-ticket") { topicId versionNumber } }',
      { topicId: 'topic-4', expectedRevision: 2 },
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({
      data: { publishLearningTopic: { topicId: 'topic-4', versionNumber: 1 } },
    });
    expect(publishTopicExecute).toHaveBeenCalledWith({
      topicId: 'topic-4',
      expectedRevision: 2,
      ticket: 'signed-ticket',
      actorUserId: authenticatedUser.id,
    });
  });

  it('should_issue_a_publication_ticket_for_the_authenticated_topic_owner', async () => {
    authoringTicketExecute.mockReturnValue({ ticket: 'topic-ticket', admissionDeadline: 123 });

    const response = await execute(
      'mutation { issueLearningTopicPublicationTicket(topicId: "topic-5", expectedRevision: 7) { ticket admissionDeadline } }',
    );

    expect(response.payload).toMatchObject({
      data: {
        issueLearningTopicPublicationTicket: {
          ticket: 'topic-ticket',
          admissionDeadline: 123,
        },
      },
    });
    expect(authoringTicketExecute).toHaveBeenCalledWith(
      { operationName: LEARNING_OPERATION_NAME.PUBLISH_TOPIC, topicId: 'topic-5', revision: 7 },
      authenticatedUser.id,
    );
  });

  it('should_issue_a_topic_visibility_ticket_for_the_authenticated_owner', async () => {
    authoringTicketExecute.mockReturnValue({
      ticket: 'topic-visibility-ticket',
      admissionDeadline: 123,
    });

    const response = await execute(
      'mutation { issueLearningTopicVisibilityTicket(topicId: "topic-9", expectedAccessRevision: 3, visibility: PUBLIC) { ticket } }',
    );

    expect(response.payload).toMatchObject({
      data: {
        issueLearningTopicVisibilityTicket: { ticket: 'topic-visibility-ticket' },
      },
    });
    expect(authoringTicketExecute).toHaveBeenCalledWith(
      {
        operationName: 'CHANGE_TOPIC_VISIBILITY',
        topicId: 'topic-9',
        revision: 3,
        visibility: 'PUBLIC',
      },
      authenticatedUser.id,
    );
  });

  it('should_change_topic_visibility_for_the_authenticated_owner', async () => {
    changeTopicVisibilityExecute.mockResolvedValue({
      topicId: 'topic-9',
      visibility: 'UNLISTED',
      accessRevision: 4,
    });

    const response = await execute(
      'mutation { changeLearningTopicVisibility(topicId: "topic-9", expectedAccessRevision: 3, visibility: UNLISTED, ticket: "signed-ticket") { topicId visibility accessRevision } }',
    );

    expect(response.payload).toMatchObject({
      data: {
        changeLearningTopicVisibility: {
          topicId: 'topic-9',
          visibility: 'UNLISTED',
          accessRevision: 4,
        },
      },
    });
    expect(changeTopicVisibilityExecute).toHaveBeenCalledWith({
      topicId: 'topic-9',
      expectedAccessRevision: 3,
      visibility: 'UNLISTED',
      ticket: 'signed-ticket',
      actorUserId: authenticatedUser.id,
    });
  });

  it('should_issue_a_topic_opening_ticket_for_a_guest', async () => {
    issueTopicOpeningTicketExecute.mockReturnValue({
      ticket: 'topic-opening-ticket',
      admissionDeadline: 1_800_000_000_000,
    });

    const response = await execute(
      'mutation { issueLearningTopicOpeningTicket(topicId: "topic-public") { ticket admissionDeadline } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({
      data: {
        issueLearningTopicOpeningTicket: {
          ticket: 'topic-opening-ticket',
          admissionDeadline: 1_800_000_000_000,
        },
      },
    });
    expect(issueTopicOpeningTicketExecute).toHaveBeenCalledWith({
      topicId: 'topic-public',
      actorUserId: undefined,
    });
  });

  it('should_issue_a_topic_exercise_ticket_for_a_guest', async () => {
    issueTopicExerciseOpeningTicketExecute.mockReturnValue({
      ticket: 'topic-exercise-ticket',
      admissionDeadline: 1_800_000_000_000,
    });

    const response = await execute(
      'mutation { issueLearningTopicExerciseOpeningTicket(topicId: "topic-public", testId: "exercise-1") { ticket admissionDeadline } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({
      data: {
        issueLearningTopicExerciseOpeningTicket: {
          ticket: 'topic-exercise-ticket',
          admissionDeadline: 1_800_000_000_000,
        },
      },
    });
    expect(issueTopicExerciseOpeningTicketExecute).toHaveBeenCalledWith({
      topicId: 'topic-public',
      testId: 'exercise-1',
      actorUserId: undefined,
    });
  });

  it('should_open_a_topic_exercise_with_its_topic_bound_ticket', async () => {
    openTestExecute.mockResolvedValue({
      openingId: 'topic-exercise-opening',
      openingCapability: 'guest-opening-secret',
      expiresAt: new Date('2026-12-06T10:00:00.000Z'),
      content: { schemaVersion: 1, title: 'Exercise', description: '', groups: [] },
      sourceAttribution: { displayName: 'Exercise author', avatarKey: null },
    });

    const response = await execute(
      'mutation { openLearningTopicExercise(topicId: "topic-public", testId: "exercise-1", ticket: "topic-exercise-ticket") { openingId openingCapability expiresAt content } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(openTestExecute).toHaveBeenCalledWith({
      topicId: 'topic-public',
      testId: 'exercise-1',
      ticket: 'topic-exercise-ticket',
      actorUserId: undefined,
      excludeFromViewCount: false,
    });
  });

  it('should_open_published_topic_content_for_a_guest_without_returning_authoring_data', async () => {
    const openedTopic: Awaited<ReturnType<OpenLearningTopicUseCase['execute']>> = {
      topicId: 'topic-public',
      versionNumber: 3,
      content: {
        schemaVersion: 1,
        title: 'Future forms',
        description: 'Practice future tenses',
        englishLevel: 'B1',
        materials: { schemaVersion: 1, type: 'doc', content: [] },
        exercises: [
          {
            testId: 'test-available',
            position: 0,
            status: 'AVAILABLE',
            title: 'Exercise 1',
            description: 'Choose the right form',
            englishLevel: 'B1',
            versionNumber: 2,
          },
          {
            testId: 'test-restricted',
            position: 1,
            status: 'RESTRICTED',
            title: null,
            description: null,
            englishLevel: null,
            versionNumber: null,
          },
        ],
      },
      viewerCanEdit: false,
    };
    openTopicExecute.mockResolvedValue(openedTopic);

    const response = await execute(
      'mutation { openLearningTopic(topicId: "topic-public", ticket: "topic-opening-ticket") { topicId versionNumber content viewerCanEdit } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(response.payload).toEqual({ data: { openLearningTopic: openedTopic } });
    expect(openTopicExecute).toHaveBeenCalledWith({
      topicId: 'topic-public',
      ticket: 'topic-opening-ticket',
      actorUserId: undefined,
      excludeFromViewCount: false,
    });
    expect(JSON.stringify(response.payload)).not.toContain('correctOptionId');
    expect(JSON.stringify(response.payload)).not.toContain('explanation');
  });

  it('should_exclude_sec_purpose_prefetch_with_parameters_from_topic_view_counts', async () => {
    openTopicExecute.mockResolvedValue({
      topicId: 'topic-public',
      versionNumber: 1,
      content: {
        schemaVersion: 1,
        title: 'Future forms',
        description: '',
        englishLevel: null,
        materials: { schemaVersion: 1, type: 'doc', content: [] },
        exercises: [],
      },
      viewerCanEdit: false,
    });

    const response = await execute(
      'mutation { openLearningTopic(topicId: "topic-public", ticket: "topic-opening-ticket") { topicId } }',
      undefined,
      false,
      { 'sec-purpose': 'prefetch;prerender' },
    );

    expect(response.status).toBe(200);
    expect(openTopicExecute).toHaveBeenCalledWith({
      topicId: 'topic-public',
      ticket: 'topic-opening-ticket',
      actorUserId: undefined,
      excludeFromViewCount: true,
    });
  });

  it('should_require_authentication_to_change_topic_visibility', async () => {
    const response = await execute(
      'mutation { changeLearningTopicVisibility(topicId: "topic-9", expectedAccessRevision: 3, visibility: PUBLIC, ticket: "signed-ticket") { topicId } }',
      undefined,
      false,
    );

    expect(response.payload).toMatchObject({ errors: [{ extensions: { code: 'UNAUTHORIZED' } }] });
    expect(changeTopicVisibilityExecute).not.toHaveBeenCalled();
  });

  it('should_require_authentication_to_copy_a_test_into_a_topic', async () => {
    const response = await execute(
      'mutation CopyTest($topicId: ID!, $sourceTestId: ID!, $sourceSnapshot: LearningTestCopySnapshot!, $expectedSourceRevision: Int!, $expectedTopicRevision: Int!, $operationId: String!) { copyLearningTestToTopic(topicId: $topicId, sourceTestId: $sourceTestId, sourceSnapshot: $sourceSnapshot, expectedSourceRevision: $expectedSourceRevision, expectedTopicRevision: $expectedTopicRevision, operationId: $operationId) { topicId testId revision } }',
      {
        topicId: 'topic-6',
        sourceTestId: 'test-6',
        sourceSnapshot: 'DRAFT',
        expectedSourceRevision: 0,
        expectedTopicRevision: 0,
        operationId: '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7',
      },
      false,
    );

    expect(response.status).toBe(200);
    expect(response.payload).toMatchObject({ errors: [{ extensions: { code: 'UNAUTHORIZED' } }] });
    expect(copyTestToTopicExecute).not.toHaveBeenCalled();
  });

  it('should_require_authentication_to_copy_a_public_topic_exercise', async () => {
    const response = await execute(
      'mutation { copyPublishedTopicExerciseToTopic(destinationTopicId: "destination-1", sourceTopicId: "source-1", sourceTopicVersion: 1, sourceTestId: "exercise-1", expectedDestinationRevision: 0, operationId: "4f7d4fd3-25f1-45f3-8c85-05b99061e2d7") { topicId testId revision } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(response.payload).toMatchObject({ errors: [{ extensions: { code: 'UNAUTHORIZED' } }] });
    expect(copyPublishedTopicExerciseExecute).not.toHaveBeenCalled();
  });

  it('should_require_authentication_to_read_a_topic_draft', async () => {
    const response = await execute(
      'query { learningTopicDraft(topicId: "topic-4") { topicId revision } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    const result = z
      .object({ errors: z.array(z.object({ message: z.string() })) })
      .parse(response.payload);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(getTopicDraftExecute).not.toHaveBeenCalled();
  });

  it('should_reject_a_request_without_a_valid_access_token', async () => {
    const response = await execute(
      'mutation { createLearningTest { testId revision } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    const result = z
      .object({ errors: z.array(z.object({ message: z.string() })) })
      .parse(response.payload);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(createExecute).not.toHaveBeenCalled();
  });

  it('should_read_a_draft_for_the_authenticated_user', async () => {
    const draft: Awaited<ReturnType<GetLearningTestDraftUseCase['execute']>> = {
      testId: 'test-2',
      revision: 4,
      accessRevision: 2,
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      topicId: null,
      content: { schemaVersion: 1, title: 'Draft', description: '', groups: [] },
    };
    getDraftExecute.mockResolvedValue(draft);

    const response = await execute(
      'query ReadDraft($testId: ID!) { learningTestDraft(testId: $testId) { testId revision accessRevision visibility topicId content } }',
      { testId: 'test-2' },
    );

    expect(response.status).toBe(200);
    expect(
      z
        .object({
          data: z.object({
            learningTestDraft: z.object({
              testId: z.string(),
              revision: z.number(),
              accessRevision: z.number(),
              visibility: z.string().nullable(),
              topicId: z.string().nullable(),
              content: z.unknown(),
            }),
          }),
        })
        .parse(response.payload),
    ).toEqual({ data: { learningTestDraft: draft } });
    expect(getDraftExecute).toHaveBeenCalledWith({
      testId: 'test-2',
      actorUserId: authenticatedUser.id,
    });
  });

  it('should_save_a_draft_and_pass_json_content_to_the_use_case', async () => {
    saveDraftExecute.mockResolvedValue({ testId: 'test-3', revision: 2 });
    const content = { schemaVersion: 1, title: 'Updated', description: '', groups: [] };

    const response = await execute(
      'mutation SaveDraft($testId: ID!, $expectedRevision: Int!, $content: LearningJSON!) { saveLearningTestDraft(testId: $testId, expectedRevision: $expectedRevision, content: $content) { testId revision } }',
      { testId: 'test-3', expectedRevision: 1, content },
    );

    expect(response.status).toBe(200);
    expect(
      z
        .object({
          data: z.object({
            saveLearningTestDraft: z.object({ testId: z.string(), revision: z.number() }),
          }),
        })
        .parse(response.payload),
    ).toEqual({ data: { saveLearningTestDraft: { testId: 'test-3', revision: 2 } } });
    expect(saveDraftExecute).toHaveBeenCalledWith({
      testId: 'test-3',
      actorUserId: authenticatedUser.id,
      expectedRevision: 1,
      content,
    });
  });

  it('should_publish_a_test_for_the_authenticated_user_and_expected_revision', async () => {
    publishTestExecute.mockResolvedValue({ testId: 'test-4', versionNumber: 2 });

    const response = await execute(
      'mutation PublishTest($testId: ID!, $expectedRevision: Int!) { publishLearningTest(testId: $testId, expectedRevision: $expectedRevision, ticket: "signed-ticket") { testId versionNumber } }',
      { testId: 'test-4', expectedRevision: 3 },
    );

    expect(response.status).toBe(200);
    expect(
      z
        .object({
          data: z.object({
            publishLearningTest: z.object({ testId: z.string(), versionNumber: z.number() }),
          }),
        })
        .parse(response.payload),
    ).toEqual({ data: { publishLearningTest: { testId: 'test-4', versionNumber: 2 } } });
    expect(publishTestExecute).toHaveBeenCalledWith({
      testId: 'test-4',
      ticket: 'signed-ticket',
      actorUserId: authenticatedUser.id,
      expectedRevision: 3,
    });
  });

  it('should_not_publish_a_test_without_a_valid_access_token', async () => {
    const response = await execute(
      'mutation { publishLearningTest(testId: "test-5", expectedRevision: 1, ticket: "signed-ticket") { testId versionNumber } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    const result = z
      .object({ errors: z.array(z.object({ message: z.string() })) })
      .parse(response.payload);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(publishTestExecute).not.toHaveBeenCalled();
  });

  it('should_change_test_visibility_for_the_authenticated_user', async () => {
    changeVisibilityExecute.mockResolvedValue({
      testId: 'test-6',
      visibility: 'PUBLIC',
      accessRevision: 2,
    });

    const response = await execute(
      'mutation ChangeVisibility($testId: ID!, $visibility: LearningTestVisibility!) { changeLearningTestVisibility(testId: $testId, visibility: $visibility, expectedAccessRevision: 1, ticket: "signed-ticket") { testId visibility accessRevision } }',
      { testId: 'test-6', visibility: 'PUBLIC' },
    );

    expect(response.status).toBe(200);
    expect(
      z
        .object({
          data: z.object({
            changeLearningTestVisibility: z.object({
              testId: z.string(),
              visibility: z.enum(['PRIVATE', 'PUBLIC', 'UNLISTED']),
              accessRevision: z.number(),
            }),
          }),
        })
        .parse(response.payload),
    ).toEqual({
      data: {
        changeLearningTestVisibility: {
          testId: 'test-6',
          visibility: 'PUBLIC',
          accessRevision: 2,
        },
      },
    });
    expect(changeVisibilityExecute).toHaveBeenCalledWith({
      testId: 'test-6',
      ticket: 'signed-ticket',
      expectedAccessRevision: 1,
      actorUserId: authenticatedUser.id,
      visibility: 'PUBLIC',
    });
  });

  it('should_reject_an_unknown_visibility_at_the_graphql_boundary', async () => {
    const response = await execute(
      'mutation { changeLearningTestVisibility(testId: "test-7", visibility: "EVERYONE", expectedAccessRevision: 1, ticket: "signed-ticket") { testId visibility accessRevision } }',
    );

    expect(response.status).toBe(400);
    expect(changeVisibilityExecute).not.toHaveBeenCalled();
  });

  it('should_issue_a_guest_opening_ticket_without_authentication', async () => {
    issueOpeningTicketExecute.mockReturnValue({
      ticket: 'signed-ticket',
      admissionDeadline: Date.now() + 1000,
    });

    const response = await execute(
      'mutation { issueLearningTestOpeningTicket(testId: "test-8") { ticket } }',
      undefined,
      false,
    );

    expect(response.status).toBe(200);
    expect(
      z
        .object({
          data: z.object({
            issueLearningTestOpeningTicket: z.object({ ticket: z.string() }),
          }),
        })
        .parse(response.payload),
    ).toEqual({ data: { issueLearningTestOpeningTicket: { ticket: 'signed-ticket' } } });
    expect(issueOpeningTicketExecute).toHaveBeenCalledWith({ testId: 'test-8' });
  });

  it('should_bind_an_opening_ticket_request_to_the_authenticated_user', async () => {
    issueOpeningTicketExecute.mockReturnValue({
      ticket: 'signed-user-ticket',
      admissionDeadline: Date.now() + 1000,
    });

    const response = await execute(
      'mutation { issueLearningTestOpeningTicket(testId: "test-9") { ticket } }',
    );

    expect(response.status).toBe(200);
    expect(issueOpeningTicketExecute).toHaveBeenCalledWith({
      testId: 'test-9',
      actorUserId: authenticatedUser.id,
    });
  });

  it('should_rate_limit_opening_ticket_issuance', async () => {
    issueOpeningTicketExecute.mockReturnValue({
      ticket: 'signed-ticket',
      admissionDeadline: Date.now() + 1000,
    });
    const responses = [];
    for (let index = 0; index < 11; index += 1) {
      responses.push(
        await execute(
          'mutation { issueLearningTestOpeningTicket(testId: "test-rate-limit") { ticket } }',
          undefined,
          false,
        ),
      );
    }

    const finalResponse = responses[responses.length - 1];
    if (finalResponse === undefined) throw new Error('Expected a rate-limit response');
    expect(finalResponse.status).toBe(200);
    expect(
      z
        .object({ errors: z.array(z.object({ message: z.string() })) })
        .safeParse(finalResponse.payload).success,
    ).toBe(true);
    expect(issueOpeningTicketExecute).toHaveBeenCalledTimes(10);
  });

  it('should_open_a_test_with_its_ticket_and_return_only_the_player_projection', async () => {
    const expiresAt = new Date('2026-11-10T12:00:00.000Z');
    openTestExecute.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'guest-capability',
      expiresAt,
      sourceAttribution: { displayName: 'Public author', avatarKey: null },
      content: {
        schemaVersion: 1,
        title: 'Public test',
        description: '',
        groups: [],
      },
    });

    const response = await execute(
      'mutation OpenTest($testId: ID!, $ticket: String!) { openLearningTest(testId: $testId, ticket: $ticket) { openingId openingCapability expiresAt sourceAttribution { displayName avatarKey } content } }',
      { testId: 'test-10', ticket: 'signed-ticket' },
      false,
    );

    expect(response.status).toBe(200);
    expect(
      z
        .object({
          data: z.object({
            openLearningTest: z.object({
              openingId: z.string(),
              openingCapability: z.string().nullable(),
              expiresAt: z.string(),
              sourceAttribution: z.object({
                displayName: z.string(),
                avatarKey: z.string().nullable(),
              }),
              content: z.unknown(),
            }),
          }),
        })
        .parse(response.payload),
    ).toEqual({
      data: {
        openLearningTest: {
          openingId: 'opening-1',
          openingCapability: 'guest-capability',
          expiresAt: expiresAt.toISOString(),
          sourceAttribution: { displayName: 'Public author', avatarKey: null },
          content: {
            schemaVersion: 1,
            title: 'Public test',
            description: '',
            groups: [],
          },
        },
      },
    });
    expect(openTestExecute).toHaveBeenCalledWith({
      testId: 'test-10',
      ticket: 'signed-ticket',
      actorUserId: undefined,
      excludeFromViewCount: false,
    });
  });
  it('should_translate_domain_errors_when_a_use_case_rejects', async () => {
    createExecute.mockRejectedValueOnce(new ConflictException('Revision conflict'));
    const response = await execute('mutation { createLearningTest { testId revision } }');
    expect(response.payload).toMatchObject({
      errors: [{ message: 'Revision conflict', extensions: { code: 'CONFLICT' } }],
    });
  });

  it('should_redact_unexpected_errors_when_a_use_case_fails', async () => {
    createExecute.mockRejectedValueOnce(new Error('SECRET DATABASE DETAIL'));
    const response = await execute('mutation { createLearningTest { testId revision } }');
    expect(response.payload).toMatchObject({
      errors: [{ message: 'Internal server error', extensions: { code: 'INTERNAL_SERVER_ERROR' } }],
    });
    expect(JSON.stringify(response.payload)).not.toContain('SECRET DATABASE DETAIL');
  });

  it('should_reject_untrusted_cookie_requests_before_executing_a_mutation', async () => {
    const response = await fetch(`${origin}/graphql`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil.test',
        cookie: 'access_token=ignored',
      },
      body: JSON.stringify({ query: 'mutation { createLearningTest { testId revision } }' }),
      signal: AbortSignal.timeout(5000),
    });
    const payload: unknown = await response.json();
    expect(payload).toMatchObject({ errors: [{ extensions: { code: 'FORBIDDEN' } }] });
    expect(createExecute).not.toHaveBeenCalled();
  });

  it('should_issue_publication_and_visibility_tickets_for_the_authenticated_owner', async () => {
    authoringTicketExecute.mockReturnValue({
      ticket: 'authoring-ticket',
      admissionDeadline: Date.now() + 1000,
    });
    const published = await execute(
      'mutation { issueLearningTestPublicationTicket(testId: "test-1", expectedRevision: 4) { ticket } }',
    );
    expect(published.payload).toMatchObject({
      data: { issueLearningTestPublicationTicket: { ticket: 'authoring-ticket' } },
    });
    expect(authoringTicketExecute).toHaveBeenCalledWith(
      { operationName: 'PUBLISH_TEST', testId: 'test-1', revision: 4 },
      authenticatedUser.id,
    );
    const visibility = await execute(
      'mutation { issueLearningTestVisibilityTicket(testId: "test-1", expectedAccessRevision: 2, visibility: PRIVATE) { ticket } }',
    );
    expect(visibility.payload).toMatchObject({
      data: { issueLearningTestVisibilityTicket: { ticket: 'authoring-ticket' } },
    });
    expect(authoringTicketExecute).toHaveBeenCalledWith(
      {
        operationName: 'CHANGE_TEST_VISIBILITY',
        testId: 'test-1',
        revision: 2,
        visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      },
      authenticatedUser.id,
    );
  });

  it('should_deny_anonymous_authoring_ticket_requests', async () => {
    const response = await execute(
      'mutation { issueLearningTestPublicationTicket(testId: "test-1", expectedRevision: 4) { ticket } }',
      undefined,
      false,
    );
    expect(response.payload).toMatchObject({ errors: [{ extensions: { code: 'UNAUTHORIZED' } }] });
    expect(authoringTicketExecute).not.toHaveBeenCalled();
  });
  it('should_hide_database_details_from_graphql_errors', async () => {
    createExecute.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('SENSITIVE DATABASE DETAIL', {
        code: 'P9999',
        clientVersion: '7.9.1',
      }),
    );
    const response = await execute('mutation { createLearningTest { testId revision } }');
    expect(response.payload).toMatchObject({
      errors: [{ message: 'Internal server error', extensions: { code: 'INTERNAL_SERVER_ERROR' } }],
    });
    expect(JSON.stringify(response.payload)).not.toContain('SENSITIVE DATABASE DETAIL');
  });

  it('should_return_only_deletion_metadata_for_an_authenticated_blocked_test_owner', async () => {
    deleteBlockedLearningTestExecute.mockResolvedValue({
      testId: 'test-1',
      deletedAt: new Date('2026-12-08T10:00:00.000Z'),
    });
    const response = await execute(
      'mutation { deleteBlockedLearningTest(testId: "test-1", operationId: "4f7d4fd3-25f1-45f3-8c85-05b99061e2d7") { testId deletedAt } }',
    );

    expect(response.payload).toEqual({
      data: {
        deleteBlockedLearningTest: {
          testId: 'test-1',
          deletedAt: '2026-12-08T10:00:00.000Z',
        },
      },
    });
    expect(deleteBlockedLearningTestExecute).toHaveBeenCalledWith({
      actorUserId: authenticatedUser.id,
      testId: 'test-1',
      operationId: '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7',
    });
  });

  it('should_require_authentication_before_deleting_a_blocked_test', async () => {
    const response = await execute(
      'mutation { deleteBlockedLearningTest(testId: "test-1", operationId: "4f7d4fd3-25f1-45f3-8c85-05b99061e2d7") { testId } }',
      undefined,
      false,
    );

    expect(JSON.stringify(response.payload)).toContain('UNAUTHORIZED');
    expect(deleteBlockedLearningTestExecute).not.toHaveBeenCalled();
  });
});
