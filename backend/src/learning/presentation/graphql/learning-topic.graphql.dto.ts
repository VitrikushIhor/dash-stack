import {
  Field,
  Float,
  GraphQLISODateTime,
  ID,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import type { CreatedLearningTopic } from '../../application/ports/authoring/learning-topic-creation.repository.port';
import type { SavedLearningTopicDraft } from '../../application/ports/authoring/learning-topic-draft.repository.port';
import {
  LEARNING_TOPIC_DRAFT_EXERCISE_STATUS,
  type LearningTopicDraftExerciseView,
  type LearningTopicDraftView,
} from '../../application/dto/authoring/learning-topic-draft-view';
import type { LearningTopicDraftContent } from '../../domain/topics/learning-topic-content.types';
import { LearningJsonScalar } from './learning-json.scalar';
import type { CopiedLearningTestToTopic } from '../../application/ports/authoring/learning-topic-exercise-copy.repository.port';
import { LEARNING_TEST_COPY_SNAPSHOT } from '../../domain/enums/learning-test-copy-snapshot';
import type { PublishedLearningTopic } from '../../application/ports/authoring/learning-topic-publication.repository.port';
import type { IssuedLearningOperationTicket } from '../../application/ports/learning-operation-ticket.port';
import type { ChangedLearningTopicVisibility } from '../../application/ports/authoring/learning-topic-visibility.repository.port';
import type { LearningTestVisibility } from '../../domain/enums/learning-test-visibility';
import type { OpenedLearningTopic } from '../../application/dto/player/opened-learning-topic';
import { LearningTestVisibilityGraphqlEnum } from './learning-test.graphql.dto';
import { LEARNING_TOPIC_EXERCISE_REMOVAL } from '../../application/commands/authoring/remove-learning-topic-exercise.command';
import { LEARNING_TOPIC_DELETION_CHOICE } from '../../application/commands/authoring/delete-learning-topic.command';
import type { DeletedLearningTopic } from '../../application/dto/authoring/deleted-learning-topic';
import {
  LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT,
  type RemovedLearningTopicExercise,
  type RestoredLearningTopicExercise,
} from '../../application/ports/authoring/learning-topic-exercise-removal.repository.port';
import type {
  LearningTopicCatalogItem,
  LearningTopicCatalogPage,
} from '../../application/ports/catalog/learning-topic-catalog.reader.port';
import {
  LEARNING_TOPIC_CATALOG_LEVEL_FILTER,
  LEARNING_TOPIC_CATALOG_SORT,
} from '../../domain/topics/learning-topic-catalog-search';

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

  @Field(() => Boolean, {
    description: 'True when the viewer owns this topic and may open its editor.',
  })
  viewerCanEdit!: boolean;
}

registerEnumType(LEARNING_TEST_COPY_SNAPSHOT, { name: 'LearningTestCopySnapshot' });
registerEnumType(LEARNING_TOPIC_DRAFT_EXERCISE_STATUS, {
  name: 'LearningTopicDraftExerciseStatus',
});
registerEnumType(LEARNING_TOPIC_EXERCISE_REMOVAL, {
  name: 'LearningTopicExerciseRemovalChoice',
});
registerEnumType(LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT, {
  name: 'LearningTopicExerciseRemovalResult',
});
registerEnumType(LEARNING_TOPIC_DELETION_CHOICE, { name: 'LearningTopicDeletionChoice' });

registerEnumType(LEARNING_TOPIC_CATALOG_LEVEL_FILTER, {
  name: 'LearningTopicCatalogEnglishLevelFilter',
});
registerEnumType(LEARNING_TOPIC_CATALOG_SORT, { name: 'LearningTopicCatalogSort' });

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

  @Field(() => LearningTestVisibilityGraphqlEnum)
  visibility!: LearningTestVisibility;

  @Field(() => LearningJsonScalar)
  content!: LearningTopicDraftContent;

  @Field(() => [LearningTopicDraftExerciseGraphqlDto])
  exercises!: readonly LearningTopicDraftExerciseGraphqlDto[];
}

@ObjectType('LearningTopicDraftExercise')
export class LearningTopicDraftExerciseGraphqlDto implements LearningTopicDraftExerciseView {
  @Field(() => ID)
  testId!: string;

  @Field(() => String, { nullable: true })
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

@ObjectType('RestoredLearningTopicExercise')
export class RestoredLearningTopicExerciseGraphqlDto implements RestoredLearningTopicExercise {
  @Field(() => ID)
  topicId!: string;

  @Field(() => ID)
  testId!: string;

  @Field(() => Int)
  revision!: number;
}

@ObjectType('DeletedLearningTopic')
export class DeletedLearningTopicGraphqlDto implements DeletedLearningTopic {
  @Field(() => ID)
  topicId!: string;

  @Field(() => GraphQLISODateTime)
  deletedAt!: Date;

  @Field(() => Int)
  detachedExerciseCount!: number;

  @Field(() => Int)
  deletedExerciseCount!: number;
}
