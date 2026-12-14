import { UseGuards } from '@nestjs/common';
import { Args, Context, ID, Query, Resolver } from '@nestjs/graphql';
import { GqlJwtAuthGuard } from '../../../../auth/presentation/guards/gql-jwt-auth.guard';
import { createHttpRequestId } from '../../../../common/configs/http-log-serializers';
import { ReviewLearningTopicUseCase } from '../../../application/use-cases/content-moderation/review-learning-topic.use-case';
import type { AuthenticatedLearningGraphqlContext } from '../learning-graphql-context';
import { ReviewedLearningTopicGraphqlDto } from './learning-topic-moderation.graphql.dto';

@Resolver()
export class LearningTopicModerationResolver {
  constructor(private readonly reviewLearningTopicUseCase: ReviewLearningTopicUseCase) {}

  @Query(() => ReviewedLearningTopicGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  reviewLearningTopic(
    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('reason', { type: () => String, nullable: true, defaultValue: null })
    reason: string | null,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<ReviewedLearningTopicGraphqlDto> {
    return this.reviewLearningTopicUseCase.execute({
      actorUserId: context.req.user.id,
      topicId,
      reason,
      requestId: createHttpRequestId(context.req),
    });
  }
}
