import { Field, ID, Int, ObjectType, registerEnumType } from '@nestjs/graphql';
import type {
  LearningPlatformRoleAssignmentPage,
  LearningPlatformRoleAssignmentSummary,
  ManagedLearningPlatformRole,
} from '../../application/dto/learning-platform-role';
import {
  LEARNING_PLATFORM_ROLE,
  type LearningPlatformRole,
} from '../../domain/platform/learning-platform-role';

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
