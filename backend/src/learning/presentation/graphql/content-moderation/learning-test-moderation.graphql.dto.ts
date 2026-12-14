import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import type { ReviewedLearningTest } from '../../../application/dto/content-moderation/reviewed-learning-test';
import type { LearningTestVisibility } from '../../../domain/enums/learning-test-visibility';
import { LearningJsonScalar } from '../learning-json.scalar';
import { LearningTestVisibilityGraphqlEnum } from '../learning-test.graphql.dto';

@ObjectType('ReviewedLearningTest')
export class ReviewedLearningTestGraphqlDto implements ReviewedLearningTest {
  @Field(() => ID)
  testId!: string;

  @Field(() => Int)
  versionNumber!: number;

  @Field(() => LearningTestVisibilityGraphqlEnum)
  visibility!: LearningTestVisibility;

  @Field()
  isRestricted!: boolean;

  @Field(() => LearningJsonScalar)
  content!: ReviewedLearningTest['content'];
}
