import { Injectable } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';
import { NotFoundException } from '../../../common/exceptions/domain.exception';
import {
  UserRepositoryPort,
  UserSummary,
  UserWithPassword,
  CreateUserData,
} from '../../application/ports/outgoing/user.repository.port';

const userSummarySelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  avatar: true,
  emailVerified: true,
  dob: true,
  bio: true,
  urls: true,
};

@Injectable()
export class PrismaUserRepository implements UserRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  findByEmail(email: string): Promise<UserSummary | null> {
    return this.prisma.user.findUnique({
      where: { email, deletedAt: null },
      select: userSummarySelect,
    });
  }

  findByEmailWithPassword(email: string): Promise<UserWithPassword | null> {
    return this.prisma.user.findUnique({
      where: { email, deletedAt: null },
      select: {
        ...userSummarySelect,
        password: true,
      },
    });
  }

  findById(id: string): Promise<UserSummary | null> {
    return this.prisma.user.findUnique({
      where: { id, deletedAt: null },
      select: userSummarySelect,
    });
  }

  create(data: CreateUserData): Promise<UserSummary> {
    return this.prisma.user.create({
      data,
      select: userSummarySelect,
    });
  }

  updateEmailVerified(email: string, date: Date): Promise<UserSummary> {
    return this.prisma.user.update({
      where: { email, deletedAt: null },
      data: { emailVerified: date },
      select: userSummarySelect,
    });
  }

  updatePassword(email: string, hashedPassword: string): Promise<UserSummary> {
    return this.prisma.user.update({
      where: { email, deletedAt: null },
      data: { password: hashedPassword },
      select: userSummarySelect,
    });
  }

  async updateProfile(
    userId: string,
    data: {
      firstName?: string | null;
      lastName?: string | null;
      dob?: Date | null;
      bio?: string | null;
      urls?: string[];
      avatar?: string | null;
    },
  ): Promise<UserSummary> {
    return this.prisma.$transaction(async (transaction) => {
      const users = await transaction.$queryRaw<Array<{ readonly id: string }>>`
        SELECT "id" FROM "User" WHERE "id" = ${userId} AND "deleted_at" IS NULL FOR UPDATE
      `;
      if (users.length === 0) {
        throw new NotFoundException('Account not found');
      }
      return transaction.user.update({
        where: { id: userId, deletedAt: null },
        data: {
          firstName: data.firstName,
          lastName: data.lastName,
          dob: data.dob,
          bio: data.bio,
          urls: data.urls,
          avatar: data.avatar,
        },
        select: userSummarySelect,
      });
    });
  }
}
