import { Field, GraphQLISODateTime, ID, Int, ObjectType, registerEnumType } from '@nestjs/graphql';
import type {
  LearningPlatformAuditEventPage,
  LearningPlatformAuditEventSummary,
  LearningPlatformRoleAssignmentPage,
  LearningPlatformRoleAssignmentSummary,
  ManagedLearningPlatformRole,
} from '../../../application/dto/platform-administration/learning-platform-role';
import {
  LEARNING_PLATFORM_ROLE,
  type LearningPlatformRole,
} from '../../../domain/platform/learning-platform-role';

registerEnumType(LEARNING_PLATFORM_ROLE, { name: 'LearningPlatformRole' });

@ObjectType('ManagedLearningPlatformRole')
export class ManagedLearningPlatformRoleGraphqlDto implements ManagedLearningPlatformRole {
  @Field(() => ID)
  targetUserId!: string;

  @Field(() => LEARNING_PLATFORM_ROLE, { nullable: true })
  role!: LearningPlatformRole | null;

  @Field(() => Int, { nullable: true })
  revision!: number | null;

  @Field()
  changed!: boolean;
}

@ObjectType('LearningPlatformRoleAssignment')
export class LearningPlatformRoleAssignmentGraphqlDto implements LearningPlatformRoleAssignmentSummary {
  @Field(() => ID)
  userId!: string;

  @Field(() => LEARNING_PLATFORM_ROLE)
  role!: LearningPlatformRole;

  @Field(() => Int)
  revision!: number;
}

@ObjectType('LearningPlatformRoleAssignmentPage')
export class LearningPlatformRoleAssignmentPageGraphqlDto implements LearningPlatformRoleAssignmentPage {
  @Field(() => [LearningPlatformRoleAssignmentGraphqlDto])
  assignments!: readonly LearningPlatformRoleAssignmentGraphqlDto[];

  @Field(() => String, { nullable: true })
  endCursor!: string | null;

  @Field()
  hasNextPage!: boolean;
}

@ObjectType('LearningPlatformAuditEvent')
export class LearningPlatformAuditEventGraphqlDto implements LearningPlatformAuditEventSummary {
  @Field(() => ID)
  id!: string;

  @Field()
  actorKey!: string;

  @Field()
  action!: string;

  @Field()
  targetKind!: string;

  @Field(() => ID)
  targetId!: string;

  @Field()
  reason!: string;

  @Field(() => GraphQLISODateTime)
  occurredAt!: Date;

  @Field(() => GraphQLISODateTime)
  expiresAt!: Date;

  @Field(() => ID, {
    nullable: true,
    description: 'Moderation case this event opened or resolved, when it refers to one.',
  })
  caseId!: string | null;
}

@ObjectType('LearningPlatformAuditEventPage')
export class LearningPlatformAuditEventPageGraphqlDto implements LearningPlatformAuditEventPage {
  @Field(() => [LearningPlatformAuditEventGraphqlDto])
  events!: readonly LearningPlatformAuditEventGraphqlDto[];

  @Field(() => String, { nullable: true })
  endCursor!: string | null;

  @Field()
  hasNextPage!: boolean;
}
