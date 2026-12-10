import { Field, GraphQLISODateTime, ID, Int, ObjectType, registerEnumType } from '@nestjs/graphql';
import type {
  LearningPlatformRole,
  LearningPlatformRoleAssignmentPage,
  LearningPlatformRoleAssignmentSummary,
  LearningPlatformAuditEventPage,
  LearningPlatformAuditEventSummary,
  ManagedLearningPlatformRole,
} from '../../application/ports/learning-platform-role-management.repository.port';

export const LearningPlatformRoleGraphqlEnum = {
  MODERATOR: 'MODERATOR',
  SENIOR_MODERATOR: 'SENIOR_MODERATOR',
  PLATFORM_ADMIN: 'PLATFORM_ADMIN',
} satisfies Record<LearningPlatformRole, LearningPlatformRole>;
registerEnumType(LearningPlatformRoleGraphqlEnum, { name: 'LearningPlatformRole' });

@ObjectType('ManagedLearningPlatformRole')
export class ManagedLearningPlatformRoleGraphqlDto implements ManagedLearningPlatformRole {
  @Field(() => ID)
  targetUserId!: string;

  @Field(() => LearningPlatformRoleGraphqlEnum, { nullable: true })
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

  @Field(() => LearningPlatformRoleGraphqlEnum)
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

  @Field(() => ID, { nullable: true })
  actorUserId!: string | null;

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
