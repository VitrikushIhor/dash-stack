import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import type {
  LearningTestLineageImpactEntry,
  LearningTestLineageImpactPreview,
} from '../../application/ports/learning-test-lineage-impact-preview.reader.port';
import type { BlockedLearningTestLineage } from '../../application/ports/learning-test-lineage-blocker.port';
import type { ResolvedLearningModerationCase } from '../../application/ports/learning-moderation-case-resolver.port';
import type { LearningTestVisibility } from '../../domain/enums/learning-test-visibility';
import { LearningTestVisibilityGraphqlEnum } from './learning-test.graphql.dto';

@ObjectType('LearningTestLineageImpactEntry')
export class LearningTestLineageImpactEntryGraphqlDto implements LearningTestLineageImpactEntry {
  @Field(() => ID)
  testId!: string;

  @Field()
  title!: string;

  @Field(() => ID, { nullable: true })
  authorUserId!: string | null;

  @Field(() => LearningTestVisibilityGraphqlEnum)
  visibility!: LearningTestVisibility;

  @Field()
  isRestricted!: boolean;
}

@ObjectType('LearningTestLineageImpactPreview')
export class LearningTestLineageImpactPreviewGraphqlDto implements LearningTestLineageImpactPreview {
  @Field(() => ID)
  rootLineageId!: string;

  @Field(() => Int, {
    description:
      'Lineage topology revision for this preview. Compare across pages; visibility, case, and restriction changes are not included.',
  })
  scopeRevision!: number;

  @Field(() => Int)
  totalTestCount!: number;

  @Field(() => [LearningTestLineageImpactEntryGraphqlDto])
  entries!: readonly LearningTestLineageImpactEntryGraphqlDto[];

  @Field({
    description:
      'True when another candidate page exists. Continue with endCursor even if self-moderation filtering returned no entries.',
  })
  hasNextPage!: boolean;

  @Field(() => ID, {
    nullable: true,
    description:
      'Last candidate ID examined, including candidates omitted by self-moderation filtering.',
  })
  endCursor!: string | null;
}

@ObjectType('BlockedLearningTestLineage')
export class BlockedLearningTestLineageGraphqlDto implements BlockedLearningTestLineage {
  @Field(() => ID)
  caseId!: string;

  @Field(() => ID)
  rootLineageId!: string;

  @Field(() => Int)
  scopeRevision!: number;

  @Field(() => Int)
  affectedTestCount!: number;
}

@ObjectType('ResolvedLearningModerationCase')
export class ResolvedLearningModerationCaseGraphqlDto implements ResolvedLearningModerationCase {
  @Field(() => ID)
  caseId!: string;

  @Field()
  state!: 'CLOSED';

  @Field()
  closedAt!: Date;

  @Field()
  evidenceExpiresAt!: Date;

  @Field(() => Int)
  liftedTestRestrictionCount!: number;

  @Field(() => Int)
  liftedTopicRestrictionCount!: number;
}
