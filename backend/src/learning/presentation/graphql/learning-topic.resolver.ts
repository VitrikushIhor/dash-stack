import { Args, Context, ID, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import type { AuthenticatedLearningGraphqlContext } from './learning-graphql-context';
import { GqlJwtAuthGuard } from '../../../auth/presentation/guards/gql-jwt-auth.guard';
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
} from './learning-topic.graphql.dto';
import { CopyLearningTestToTopicUseCase } from '../../application/use-cases/copy-learning-test-to-topic.use-case';
import type { LearningTestCopySnapshot } from '../../domain/enums/learning-test-copy-snapshot';

@Resolver()
export class LearningTopicResolver {
  constructor(
    private readonly createLearningTopicUseCase: CreateLearningTopicUseCase,
    private readonly getLearningTopicDraftUseCase: GetLearningTopicDraftUseCase,
    private readonly saveLearningTopicDraftUseCase: SaveLearningTopicDraftUseCase,
    private readonly copyLearningTestToTopicUseCase: CopyLearningTestToTopicUseCase,
  ) {}

  @Mutation(() => CreatedLearningTopicGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  createLearningTopic(
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<CreatedLearningTopicGraphqlDto> {
    return this.createLearningTopicUseCase.execute({ actorUserId: context.req.user.id });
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
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<SavedLearningTopicDraftGraphqlDto> {
    return this.saveLearningTopicDraftUseCase.execute({
      topicId,
      actorUserId: context.req.user.id,
      expectedRevision,
      content,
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
}
