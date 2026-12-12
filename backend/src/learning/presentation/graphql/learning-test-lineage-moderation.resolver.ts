import { UseGuards } from '@nestjs/common';
import { Args, Context, ID, Int, Query, Resolver } from '@nestjs/graphql';
import { GqlJwtAuthGuard } from '../../../auth/presentation/guards/gql-jwt-auth.guard';
import { createHttpRequestId } from '../../../common/configs/http-log-serializers';
import { PreviewLearningTestLineageBlockImpactUseCase } from '../../application/use-cases/preview-learning-test-lineage-block-impact.use-case';
import { LEARNING_MODERATION_REVIEW } from '../../domain/moderation/learning-moderation';
import type { AuthenticatedLearningGraphqlContext } from './learning-graphql-context';
import { LearningTestLineageImpactPreviewGraphqlDto } from './learning-test-lineage-moderation.graphql.dto';

@Resolver()
export class LearningTestLineageModerationResolver {
  constructor(
    private readonly previewLearningTestLineageBlockImpactUseCase: PreviewLearningTestLineageBlockImpactUseCase,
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
}
