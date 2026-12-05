import { Field, ID, Int, ObjectType, registerEnumType } from '@nestjs/graphql';
import type { CreatedLearningTopic } from '../../application/ports/learning-topic-creation.repository.port';
import type { SavedLearningTopicDraft } from '../../application/ports/learning-topic-draft.repository.port';
import type { LearningTopicDraftView } from '../../application/dto/learning-topic-draft-view';
import type { LearningTopicDraftContent } from '../../domain/topics/learning-topic-content.types';
import { LearningJsonScalar } from './learning-json.scalar';
import type { CopiedLearningTestToTopic } from '../../application/ports/learning-topic-exercise-copy.repository.port';
import { LEARNING_TEST_COPY_SNAPSHOT } from '../../domain/enums/learning-test-copy-snapshot';

export const LearningTestCopySnapshotGraphqlEnum = LEARNING_TEST_COPY_SNAPSHOT;
registerEnumType(LearningTestCopySnapshotGraphqlEnum, { name: 'LearningTestCopySnapshot' });

@ObjectType('CreatedLearningTopic')
export class CreatedLearningTopicGraphqlDto implements CreatedLearningTopic {
  @Field(() => ID)
  topicId!: string;

  @Field(() => Int)
  revision!: number;
}

@ObjectType('SavedLearningTopicDraft')
export class SavedLearningTopicDraftGraphqlDto implements SavedLearningTopicDraft {
  @Field(() => ID)
  topicId!: string;

  @Field(() => Int)
  revision!: number;
}

@ObjectType('CopiedLearningTestToTopic')
export class CopiedLearningTestToTopicGraphqlDto implements CopiedLearningTestToTopic {
  @Field(() => ID)
  topicId!: string;

  @Field(() => ID)
  testId!: string;

  @Field(() => Int)
  revision!: number;
}

@ObjectType('LearningTopicDraft')
export class LearningTopicDraftGraphqlDto implements LearningTopicDraftView {
  @Field(() => ID)
  topicId!: string;

  @Field(() => Int)
  revision!: number;

  @Field(() => Int)
  accessRevision!: number;

  @Field(() => LearningJsonScalar)
  content!: LearningTopicDraftContent;
}
