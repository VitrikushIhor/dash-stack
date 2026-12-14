import { UseGuards } from '@nestjs/common';
import { Args, Context, ID, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { GqlJwtAuthGuard } from '../../../../auth/presentation/guards/gql-jwt-auth.guard';
import { createHttpRequestId } from '../../../../common/configs/http-log-serializers';
import { PreviewLearningTestLineageBlockImpactUseCase } from '../../../application/use-cases/content-moderation/preview-learning-test-lineage-block-impact.use-case';
import { BlockLearningTestLineageUseCase } from '../../../application/use-cases/content-moderation/block-learning-test-lineage.use-case';
import { LEARNING_MODERATION_REVIEW } from '../../../domain/moderation/learning-moderation';
import { ResolveLearningModerationCaseUseCase } from '../../../application/use-cases/content-moderation/resolve-learning-moderation-case.use-case';
import { PurgeLearningContentUseCase } from '../../../application/use-cases/content-moderation/purge-learning-content.use-case';
import type { AuthenticatedLearningGraphqlContext } from '../learning-graphql-context';
import {
  BlockedLearningTestLineageGraphqlDto,
  LearningTestLineageImpactPreviewGraphqlDto,
  PurgedLearningContentGraphqlDto,
  ResolvedLearningModerationCaseGraphqlDto,
} from './learning-test-lineage-moderation.graphql.dto';

@Resolver()
export class LearningTestLineageModerationResolver {
  constructor(
    private readonly previewLearningTestLineageBlockImpactUseCase: PreviewLearningTestLineageBlockImpactUseCase,
    private readonly blockLearningTestLineageUseCase: BlockLearningTestLineageUseCase,
    private readonly resolveLearningModerationCaseUseCase: ResolveLearningModerationCaseUseCase,
    private readonly purgeLearningContentUseCase: PurgeLearningContentUseCase,
  ) {}

  @Query(() => LearningTestLineageImpactPreviewGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  previewLearningTestLineageBlockImpact(
    @Args('testId', { type: () => ID }) testId: string,
    @Args('afterTestId', { type: () => ID, nullable: true, defaultValue: null })
    afterTestId: string | null,
    @Args('first', {
      type: () => Int,
      defaultValue: LEARNING_MODERATION_REVIEW.DEFAULT_LINEAGE_PREVIEW_PAGE_SIZE,
    })
    first: number,
    @Args('reason', { type: () => String, nullable: true, defaultValue: null })
    reason: string | null,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<LearningTestLineageImpactPreviewGraphqlDto> {
    return this.previewLearningTestLineageBlockImpactUseCase.execute({
      actorUserId: context.req.user.id,
      testId,
      afterTestId,
      first,
      reason,
      requestId: createHttpRequestId(context.req),
    });
  }

  @Mutation(() => BlockedLearningTestLineageGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  blockLearningTestLineage(
    @Args('testId', { type: () => ID }) testId: string,
    @Args('expectedScopeRevision', { type: () => Int }) expectedScopeRevision: number,
    @Args('reason') reason: string,
    @Args('confirmation') confirmation: string,
    @Args('idempotencyKey') idempotencyKey: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<BlockedLearningTestLineageGraphqlDto> {
    return this.blockLearningTestLineageUseCase.execute({
      actorUserId: context.req.user.id,
      testId,
      expectedScopeRevision,
      reason,
      confirmation,
      idempotencyKey,
      requestId: createHttpRequestId(context.req),
    });
  }

  @Mutation(() => ResolvedLearningModerationCaseGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  resolveLearningModerationCase(
    @Args('caseId', { type: () => ID }) caseId: string,
    @Args('reason') reason: string,
    @Args('confirmation') confirmation: string,
    @Args('idempotencyKey') idempotencyKey: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<ResolvedLearningModerationCaseGraphqlDto> {
    return this.resolveLearningModerationCaseUseCase.execute({
      actorUserId: context.req.user.id,
      caseId,
      reason,
      confirmation,
      idempotencyKey,
      requestId: createHttpRequestId(context.req),
    });
  }

  @Mutation(() => PurgedLearningContentGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  purgeLearningContent(
    @Args('targetKind') targetKind: string,
    @Args('targetId', { type: () => ID }) targetId: string,
    @Args('reason') reason: string,
    @Args('confirmation') confirmation: string,
    @Args('idempotencyKey') idempotencyKey: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<PurgedLearningContentGraphqlDto> {
    return this.purgeLearningContentUseCase.execute({
      actorUserId: context.req.user.id,
      targetKind,
      targetId,
      reason,
      confirmation,
      idempotencyKey,
      requestId: createHttpRequestId(context.req),
    });
  }
}
