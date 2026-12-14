import { UseGuards } from '@nestjs/common';
import { Args, Context, ID, Query, Resolver } from '@nestjs/graphql';
import { GqlJwtAuthGuard } from '../../../../auth/presentation/guards/gql-jwt-auth.guard';
import { createHttpRequestId } from '../../../../common/configs/http-log-serializers';
import { ReviewLearningTestUseCase } from '../../../application/use-cases/content-moderation/review-learning-test.use-case';
import type { AuthenticatedLearningGraphqlContext } from '../learning-graphql-context';
import { ReviewedLearningTestGraphqlDto } from './learning-test-moderation.graphql.dto';

@Resolver()
export class LearningTestModerationResolver {
  constructor(private readonly reviewLearningTestUseCase: ReviewLearningTestUseCase) {}

  @Query(() => ReviewedLearningTestGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  reviewLearningTest(
    @Args('testId', { type: () => ID }) testId: string,
    @Args('reason', { type: () => String, nullable: true, defaultValue: null })
    reason: string | null,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<ReviewedLearningTestGraphqlDto> {
    return this.reviewLearningTestUseCase.execute({
      actorUserId: context.req.user.id,
      testId,
      reason,
      requestId: createHttpRequestId(context.req),
    });
  }
}
