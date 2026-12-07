import {
  Field,
  Float,
  GraphQLISODateTime,
  ID,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import type { CreatedLearningTopic } from '../../application/ports/learning-topic-creation.repository.port';
import type { SavedLearningTopicDraft } from '../../application/ports/learning-topic-draft.repository.port';
import {
  LEARNING_TOPIC_DRAFT_EXERCISE_STATUS,
  type LearningTopicDraftExerciseView,
  type LearningTopicDraftView,
} from '../../application/dto/learning-topic-draft-view';
import type { LearningTopicDraftContent } from '../../domain/topics/learning-topic-content.types';
import { LearningJsonScalar } from './learning-json.scalar';
import type { CopiedLearningTestToTopic } from '../../application/ports/learning-topic-exercise-copy.repository.port';
import { LEARNING_TEST_COPY_SNAPSHOT } from '../../domain/enums/learning-test-copy-snapshot';
import type { PublishedLearningTopic } from '../../application/ports/learning-topic-publication.repository.port';
import type { IssuedLearningOperationTicket } from '../../application/ports/learning-operation-ticket.port';
import type { ChangedLearningTopicVisibility } from '../../application/ports/learning-topic-visibility.repository.port';
import type { OpenedLearningTopic } from '../../application/dto/opened-learning-topic';
import { type LearningTestVisibility } from '../../domain/enums/learning-test-visibility';
import { LearningTestVisibilityGraphqlEnum } from './learning-test.graphql.dto';
import { LEARNING_TOPIC_EXERCISE_REMOVAL } from '../../application/commands/remove-learning-topic-exercise.command';
import {
  LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT,
  type RemovedLearningTopicExercise,
} from '../../application/ports/learning-topic-exercise-removal.repository.port';
import type {
  LearningTopicCatalogItem,
  LearningTopicCatalogPage,
} from '../../application/ports/learning-topic-catalog.reader.port';

@ObjectType('LearningTopicAuthoringTicket')
export class LearningTopicAuthoringTicketGraphqlDto implements IssuedLearningOperationTicket {
  @Field()
  ticket!: string;

  @Field(() => Float)
  admissionDeadline!: number;
}

@ObjectType('PublishedLearningTopic')
export class PublishedLearningTopicGraphqlDto implements PublishedLearningTopic {
  @Field(() => ID)
  topicId!: string;

  @Field(() => Int)
  versionNumber!: number;
}

@ObjectType('ChangedLearningTopicVisibility')
export class ChangedLearningTopicVisibilityGraphqlDto implements ChangedLearningTopicVisibility {
  @Field(() => ID)
  topicId!: string;

  @Field(() => LearningTestVisibilityGraphqlEnum)
  visibility!: LearningTestVisibility;

  @Field(() => Int)
  accessRevision!: number;
}

@ObjectType('LearningTopicOpeningTicket')
export class LearningTopicOpeningTicketGraphqlDto implements IssuedLearningOperationTicket {
  @Field()
  ticket!: string;

  @Field(() => Float)
  admissionDeadline!: number;
}

@ObjectType('LearningTopicExerciseOpeningTicket')
export class LearningTopicExerciseOpeningTicketGraphqlDto implements IssuedLearningOperationTicket {
  @Field()
  ticket!: string;

  @Field(() => Float)
  admissionDeadline!: number;
}

@ObjectType('OpenedLearningTopic')
export class OpenedLearningTopicGraphqlDto implements OpenedLearningTopic {
  @Field(() => ID)
  topicId!: string;

  @Field(() => Int)
  versionNumber!: number;

  @Field(() => LearningJsonScalar)
  content!: OpenedLearningTopic['content'];
}

export const LearningTestCopySnapshotGraphqlEnum = LEARNING_TEST_COPY_SNAPSHOT;
registerEnumType(LearningTestCopySnapshotGraphqlEnum, { name: 'LearningTestCopySnapshot' });
registerEnumType(LEARNING_TOPIC_DRAFT_EXERCISE_STATUS, {
  name: 'LearningTopicDraftExerciseStatus',
});
registerEnumType(LEARNING_TOPIC_EXERCISE_REMOVAL, {
  name: 'LearningTopicExerciseRemovalChoice',
});
registerEnumType(LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT, {
  name: 'LearningTopicExerciseRemovalResult',
});

export const LearningTopicCatalogEnglishLevelFilterGraphqlEnum = {
  A1: 'A1',
  A2: 'A2',
  B1: 'B1',
  B2: 'B2',
  C1: 'C1',
  C2: 'C2',
  NONE: 'NONE',
} as const;
registerEnumType(LearningTopicCatalogEnglishLevelFilterGraphqlEnum, {
  name: 'LearningTopicCatalogEnglishLevelFilter',
});

export const LearningTopicCatalogSortGraphqlEnum = {
  NEWEST: 'NEWEST',
  MOST_VIEWED: 'MOST_VIEWED',
  TITLE: 'TITLE',
} as const;
registerEnumType(LearningTopicCatalogSortGraphqlEnum, { name: 'LearningTopicCatalogSort' });

@ObjectType('LearningTopicCatalogItem')
export class LearningTopicCatalogItemGraphqlDto implements LearningTopicCatalogItem {
  @Field(() => ID)
  topicId!: string;

  @Field()
  title!: string;

  @Field()
  description!: string;

  @Field(() => String, { nullable: true })
  englishLevel!: LearningTopicCatalogItem['englishLevel'];

  @Field(() => GraphQLISODateTime)
  publishedAt!: Date;

  @Field(() => Float)
  pageOpenCount!: number;
}

@ObjectType('LearningTopicCatalogPage')
export class LearningTopicCatalogPageGraphqlDto implements LearningTopicCatalogPage {
  @Field(() => [LearningTopicCatalogItemGraphqlDto])
  items!: readonly LearningTopicCatalogItemGraphqlDto[];

  @Field(() => Float)
  totalCount!: number;

  @Field(() => Int)
  page!: number;

  @Field(() => Int)
  pageSize!: number;
}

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

  @Field(() => [LearningTopicDraftExerciseGraphqlDto])
  exercises!: readonly LearningTopicDraftExerciseGraphqlDto[];
}

@ObjectType('LearningTopicDraftExercise')
export class LearningTopicDraftExerciseGraphqlDto implements LearningTopicDraftExerciseView {
  @Field(() => ID)
  testId!: string;

  @Field({ nullable: true })
  title!: string | null;

  @Field(() => Int, { nullable: true })
  draftPosition!: number | null;

  @Field(() => Int, { nullable: true })
  publishedPosition!: number | null;

  @Field(() => LEARNING_TOPIC_DRAFT_EXERCISE_STATUS)
  status!: LearningTopicDraftExerciseView['status'];
}

@ObjectType('RemovedLearningTopicExercise')
export class RemovedLearningTopicExerciseGraphqlDto implements RemovedLearningTopicExercise {
  @Field(() => ID)
  topicId!: string;

  @Field(() => ID)
  testId!: string;

  @Field(() => Int)
  revision!: number;

  @Field(() => LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT)
  result!: RemovedLearningTopicExercise['result'];
}
