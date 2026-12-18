import { Args, Context, ID, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { GqlJwtAuthGuard } from '../../../../auth/presentation/guards/gql-jwt-auth.guard';
import { createHttpRequestId } from '../../../../common/configs/http-log-serializers';
import type { AuthenticatedLearningGraphqlContext } from '../learning-graphql-context';
import { GetMyLearningPlatformRoleUseCase } from '../../../application/use-cases/platform-administration/get-my-learning-platform-role.use-case';
import { ManageLearningPlatformRoleUseCase } from '../../../application/use-cases/platform-administration/manage-learning-platform-role.use-case';
import {
  LearningPlatformAuditEventPageGraphqlDto,
  LearningPlatformRoleAssignmentPageGraphqlDto,
  ManagedLearningPlatformRoleGraphqlDto,
} from './learning-platform-role.graphql.dto';
import { LEARNING_PLATFORM_AUDIT } from '../../../domain/platform/learning-platform-audit';
import {
  LEARNING_PLATFORM_ROLE,
  LEARNING_PLATFORM_ROLE_CHANGE,
  type LearningPlatformRole,
} from '../../../domain/platform/learning-platform-role';

@Resolver()
export class LearningPlatformRoleResolver {
  constructor(
    private readonly manageRoleUseCase: ManageLearningPlatformRoleUseCase,
    private readonly getMyRoleUseCase: GetMyLearningPlatformRoleUseCase,
  ) {}

  @Query(() => LEARNING_PLATFORM_ROLE, { nullable: true })
  @UseGuards(GqlJwtAuthGuard)
  async myLearningPlatformRole(
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<LearningPlatformRole | null> {
    const { role } = await this.getMyRoleUseCase.execute({ actorUserId: context.req.user.id });
    return role;
  }

  @Query(() => LearningPlatformRoleAssignmentPageGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  learningPlatformRoleAssignments(
    @Args('first', {
      type: () => Int,
      defaultValue: LEARNING_PLATFORM_ROLE_CHANGE.DEFAULT_PAGE_SIZE,
    })
    first: number,
    @Args('afterUserId', { type: () => ID, nullable: true, defaultValue: null })
    afterUserId: string | null,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<LearningPlatformRoleAssignmentPageGraphqlDto> {
    return this.manageRoleUseCase
      .list({ actorUserId: context.req.user.id, first, afterUserId })
      .then((result) => ({ ...result }));
  }

  @Query(() => LearningPlatformAuditEventPageGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  learningPlatformAuditEvents(
    @Args('first', {
      type: () => Int,
      defaultValue: LEARNING_PLATFORM_AUDIT.HISTORY.DEFAULT_PAGE_SIZE,
    })
    first: number,
    @Args('after', { type: () => String, nullable: true, defaultValue: null })
    afterCursor: string | null,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<LearningPlatformAuditEventPageGraphqlDto> {
    return this.manageRoleUseCase
      .listAuditEvents({ actorUserId: context.req.user.id, first, afterCursor })
      .then((result) => ({ ...result }));
  }

  @Mutation(() => ManagedLearningPlatformRoleGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  changeLearningPlatformRole(
    @Args('targetUserId', { type: () => ID }) targetUserId: string,
    @Args('role', { type: () => LEARNING_PLATFORM_ROLE }) role: LearningPlatformRole,
    @Args('expectedRevision', { type: () => Int, nullable: true, defaultValue: null })
    expectedRevision: number | null,
    @Args('reason') reason: string,
    @Args('confirmation') confirmation: string,
    @Args('idempotencyKey') idempotencyKey: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<ManagedLearningPlatformRoleGraphqlDto> {
    return this.manageRoleUseCase
      .change({
        actorUserId: context.req.user.id,
        targetUserId,
        role,
        expectedRevision,
        reason,
        confirmation,
        idempotencyKey,
        requestId: createHttpRequestId(context.req),
      })
      .then((result) => ({ ...result, targetUserId }));
  }

  @Mutation(() => ManagedLearningPlatformRoleGraphqlDto)
  @UseGuards(GqlJwtAuthGuard)
  revokeLearningPlatformRole(
    @Args('targetUserId', { type: () => ID }) targetUserId: string,
    @Args('expectedRevision', { type: () => Int }) expectedRevision: number,
    @Args('reason') reason: string,
    @Args('confirmation') confirmation: string,
    @Args('idempotencyKey') idempotencyKey: string,
    @Context() context: AuthenticatedLearningGraphqlContext,
  ): Promise<ManagedLearningPlatformRoleGraphqlDto> {
    return this.manageRoleUseCase
      .revoke({
        actorUserId: context.req.user.id,
        targetUserId,
        expectedRevision,
        reason,
        confirmation,
        idempotencyKey,
        requestId: createHttpRequestId(context.req),
      })
      .then((result) => ({ ...result, targetUserId }));
  }
}
