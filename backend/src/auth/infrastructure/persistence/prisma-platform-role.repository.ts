import { Injectable } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';
import { InternalErrorException } from '../../../common/exceptions/domain.exception';
import {
  isLearningPlatformRole,
  type LearningPlatformRole,
} from '../../../learning/domain/platform/learning-platform-role';
import type { PlatformRoleRepositoryPort } from '../../application/ports/outgoing/platform-role.repository.port';
import { AUTH_ERRORS } from '../../domain/constants/auth-errors';

@Injectable()
export class PrismaPlatformRoleRepository implements PlatformRoleRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findByUserId(userId: string): Promise<LearningPlatformRole | null> {
    const assignment = await this.prisma.platformRoleAssignment.findUnique({
      where: { userId },
      select: { role: true },
    });
    if (!assignment) return null;
    if (!isLearningPlatformRole(assignment.role)) {
      throw new InternalErrorException(AUTH_ERRORS.UNKNOWN_PLATFORM_ROLE);
    }
    return assignment.role;
  }
}
