import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import type {
  ReviewedLearningTopic,
  ReviewedLearningTopicExercise,
} from '../../../application/dto/content-moderation/reviewed-learning-topic';
import type { LearningTestVisibility } from '../../../domain/enums/learning-test-visibility';
import { LearningJsonScalar } from '../learning-json.scalar';
import { LearningTestVisibilityGraphqlEnum } from '../learning-test.graphql.dto';

@ObjectType('ReviewedLearningTopicExercise')
export class ReviewedLearningTopicExerciseGraphqlDto implements ReviewedLearningTopicExercise {
  @Field(() => ID)
  testId!: string;

  @Field(() => Int)
  versionNumber!: number;

  @Field()
  isRestricted!: boolean;

  @Field(() => LearningJsonScalar)
  content!: ReviewedLearningTopicExercise['content'];
}

@ObjectType('ReviewedLearningTopic')
export class ReviewedLearningTopicGraphqlDto implements ReviewedLearningTopic {
  @Field(() => ID)
  topicId!: string;

  @Field(() => Int)
  versionNumber!: number;

  @Field(() => LearningTestVisibilityGraphqlEnum)
  visibility!: LearningTestVisibility;

  @Field()
  isRestricted!: boolean;

  @Field(() => LearningJsonScalar)
  content!: ReviewedLearningTopic['content'];

  @Field(() => [ReviewedLearningTopicExerciseGraphqlDto])
  exercises!: readonly ReviewedLearningTopicExerciseGraphqlDto[];
}
