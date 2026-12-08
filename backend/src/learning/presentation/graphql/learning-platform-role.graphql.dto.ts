import { Field, ID, Int, ObjectType, registerEnumType } from '@nestjs/graphql';
import type {
  LearningPlatformRole,
  LearningPlatformRoleAssignmentPage,
  LearningPlatformRoleAssignmentSummary,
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
