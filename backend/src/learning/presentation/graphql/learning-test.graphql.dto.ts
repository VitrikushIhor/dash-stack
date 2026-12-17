import { Field, GraphQLISODateTime, ID, Int, ObjectType, registerEnumType } from '@nestjs/graphql';
import type { CreatedLearningTest } from '../../application/ports/authoring/learning-test-creation.repository.port';
import type { SavedLearningTestDraft } from '../../application/ports/authoring/learning-test-draft.repository.port';
import type { PublishedLearningTest } from '../../application/ports/authoring/learning-test-publication.repository.port';
import type { LearningTestDraftContent } from '../../domain/tests/learning-test-content.types';
import {
  LEARNING_TEST_VISIBILITY,
  type LearningTestVisibility,
} from '../../domain/enums/learning-test-visibility';
import type { ChangedLearningTestVisibility } from '../../application/ports/authoring/learning-test-visibility.repository.port';
import type { DeletedBlockedLearningTest } from '../../application/dto/authoring/deleted-blocked-learning-test';
import type { OpenedLearningTest } from '../../application/dto/player/opened-learning-test';
import type { LearningTestPlayerContent } from '../../application/dto/player/learning-test-player-content';
import type { LearningSourceAttribution } from '../../domain/tests/learning-source-attribution';
import type { SubmitLearningTestUseCase } from '../../application/use-cases/player/submit-learning-test.use-case';
import { LearningJsonScalar } from './learning-json.scalar';

export const LearningTestVisibilityGraphqlEnum = LEARNING_TEST_VISIBILITY;
registerEnumType(LearningTestVisibilityGraphqlEnum, { name: 'LearningTestVisibility' });

@ObjectType('CreatedLearningTest')
export class CreatedLearningTestGraphqlDto implements CreatedLearningTest {
  @Field(() => ID)
  testId!: string;

  @Field(() => Int)
  revision!: number;
}

@ObjectType('SavedLearningTestDraft')
export class SavedLearningTestDraftGraphqlDto implements SavedLearningTestDraft {
  @Field(() => ID)
  testId!: string;

  @Field(() => Int)
  revision!: number;
}

@ObjectType('PublishedLearningTest')
export class PublishedLearningTestGraphqlDto implements PublishedLearningTest {
  @Field(() => ID)
  testId!: string;

  @Field(() => Int)
  versionNumber!: number;
}

@ObjectType('ChangedLearningTestVisibility')
export class ChangedLearningTestVisibilityGraphqlDto implements ChangedLearningTestVisibility {
  @Field(() => ID)
  testId!: string;

  @Field(() => LearningTestVisibilityGraphqlEnum)
  visibility!: LearningTestVisibility;

  @Field(() => Int)
  accessRevision!: number;
}

@ObjectType('DeletedBlockedLearningTest')
export class DeletedBlockedLearningTestGraphqlDto implements DeletedBlockedLearningTest {
  @Field(() => ID)
  testId!: string;

  @Field(() => GraphQLISODateTime)
  deletedAt!: Date;
}

@ObjectType('LearningTestOpeningTicket')
export class LearningTestOpeningTicketGraphqlDto {
  @Field()
  ticket!: string;
}

@ObjectType('LearningTestSubmissionTicket')
export class LearningTestSubmissionTicketGraphqlDto {
  @Field()
  ticket!: string;
}

@ObjectType('SubmittedLearningTest')
export class SubmittedLearningTestGraphqlDto implements Awaited<
  ReturnType<SubmitLearningTestUseCase['execute']>
> {
  @Field(() => ID)
  attemptId!: string;

  @Field(() => String, { nullable: true })
  resultCapability!: string | null;

  @Field(() => GraphQLISODateTime)
  submittedAt!: Date;

  @Field(() => GraphQLISODateTime)
  expiresAt!: Date;

  @Field(() => LearningJsonScalar)
  content!: LearningTestPlayerContent;

  @Field(() => LearningJsonScalar)
  score!: Awaited<ReturnType<SubmitLearningTestUseCase['execute']>>['score'];

  @Field(() => LearningJsonScalar)
  questions!: Awaited<ReturnType<SubmitLearningTestUseCase['execute']>>['questions'];
}

@ObjectType('LearningTestAuthoringTicket')
export class LearningTestAuthoringTicketGraphqlDto {
  @Field()
  ticket!: string;
}

@ObjectType('OpenedLearningTest')
export class OpenedLearningTestGraphqlDto implements OpenedLearningTest {
  @Field(() => ID)
  openingId!: string;

  @Field(() => String, { nullable: true })
  openingCapability!: string | null;

  @Field(() => GraphQLISODateTime)
  expiresAt!: Date;

  @Field(() => LearningJsonScalar)
  content!: LearningTestPlayerContent;

  @Field(() => LearningSourceAttributionGraphqlDto)
  sourceAttribution!: LearningSourceAttribution;
}

@ObjectType('LearningSourceAttribution')
export class LearningSourceAttributionGraphqlDto implements LearningSourceAttribution {
  @Field()
  displayName!: string;

  @Field(() => String, { nullable: true })
  avatarKey!: string | null;
}

@ObjectType('LearningTestDraft')
export class LearningTestDraftGraphqlDto {
  @Field(() => ID)
  testId!: string;

  @Field(() => Int)
  revision!: number;

  @Field(() => Int)
  accessRevision!: number;

  @Field(() => LearningTestVisibilityGraphqlEnum, { nullable: true })
  visibility!: LearningTestVisibility | null;

  @Field(() => ID, { nullable: true })
  topicId!: string | null;

  @Field(() => LearningJsonScalar)
  content!: LearningTestDraftContent;
}
