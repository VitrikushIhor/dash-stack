import { OrganizationReadModel } from '../../application/read-models/organization.read-model';
import { TenantContextReadModel } from '../../application/read-models/tenant-context.read-model';
import { Injectable } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';
import { ensureActiveUserLocked } from '../../../common/persistence/lock-active-user';
import { PrismaOrganizationMapper } from './prisma-organization.mapper';
import { PrismaOrgRoleMapper } from './mappers/org-role.mapper';
import {
  CreateOrganizationData,
  OrganizationRepositoryPort,
} from '../../application/ports/organization.port';

@Injectable()
export class PrismaOrganizationRepository implements OrganizationRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  private readonly countSelect = {
    projects: true,
    memberships: true,
    calendarEvents: true,
  } as const;

  async create(
    userId: string,
    uniqueSlug: string,
    data: CreateOrganizationData,
  ): Promise<OrganizationReadModel> {
    const rawOrg = await this.prisma.$transaction(async (tx) => {
      await ensureActiveUserLocked(tx, userId);
      return tx.organization.create({
        data: {
          ...data,
          slug: uniqueSlug,
          memberships: {
            create: {
              userId,
              role: 'OWNER',
            },
          },
          labels: {
            create: [
              { name: 'Internal', color: 'orange' },
              { name: 'Marketing', color: 'lime' },
              { name: 'Bug', color: 'red' },
              { name: 'Feature', color: 'blue' },
              { name: 'Documentation', color: 'purple' },
              { name: 'Design', color: 'pink' },
            ],
          },
        },
        include: {
          _count: { select: this.countSelect },
        },
      });
    });

    return PrismaOrganizationMapper.toReadModel(rawOrg);
  }

  async findManyByUserId(userId: string): Promise<OrganizationReadModel[]> {
    const rawOrgs = await this.prisma.organization.findMany({
      where: { memberships: { some: { userId } } },
      include: {
        _count: { select: this.countSelect },
      },
    });

    return rawOrgs.map((org) => PrismaOrganizationMapper.toReadModel(org) as OrganizationReadModel);
  }

  async countByUserId(userId: string): Promise<number> {
    return this.prisma.membership.count({
      where: { userId },
    });
  }

  async findById(id: string, requesterId: string): Promise<OrganizationReadModel | null> {
    const rawOrg = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        _count: { select: this.countSelect },
        memberships: {
          where: { userId: requesterId },
          select: { role: true },
          take: 1,
        },
      },
    });

    return PrismaOrganizationMapper.toReadModel(rawOrg);
  }

  async findUserMemberships(userId: string) {
    const memberships = await this.prisma.membership.findMany({
      where: { userId },
      select: {
        role: true,
        organization: {
          select: { id: true, name: true, slug: true, logo: true },
        },
      },
    });
    return memberships.map((m) => ({
      ...m,
      role: PrismaOrgRoleMapper.toDomain(m.role),
    }));
  }

  async update(
    id: string,
    data: Partial<CreateOrganizationData>,
  ): Promise<OrganizationReadModel | null> {
    const rawOrg = await this.prisma.organization.update({
      where: { id },
      data,
      include: {
        _count: { select: this.countSelect },
      },
    });

    return PrismaOrganizationMapper.toReadModel(rawOrg);
  }

  async delete(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // Block new task inserts and finish existing attachment writes before quarantine.
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Organization" WHERE "id" = ${id} FOR UPDATE
      `;
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "tasks" WHERE "organizationId" = ${id}
        ORDER BY "id" FOR UPDATE
      `;
      await tx.storedFile.updateMany({
        where: { task: { organizationId: id }, deletionPendingAt: null },
        data: { deletionPendingAt: new Date() },
      });
      await tx.organization.delete({ where: { id } });
    });
  }

  async findOrganizationMembers(orgId: string) {
    return this.prisma.membership.findMany({
      where: { orgId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            avatar: true,
          },
        },
      },
    });
  }

  async findOrganizationMember(orgId: string, userId: string) {
    return this.prisma.membership.findFirst({
      where: {
        orgId,
        userId,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            avatar: true,
          },
        },
      },
    });
  }

  async existsBySlug(slug: string): Promise<boolean> {
    const existing = await this.prisma.organization.findUnique({
      where: { slug },
      select: { id: true },
    });
    return !!existing;
  }

  async findMembershipBySlugAndUserId(
    slug: string,
    userId: string,
  ): Promise<TenantContextReadModel | null> {
    const membership = await this.prisma.membership.findFirst({
      where: {
        userId,
        organization: { slug },
      },
      include: {
        organization: true,
      },
    });

    if (!membership) {
      return null;
    }

    return PrismaOrganizationMapper.toTenantContext(membership);
  }
}
