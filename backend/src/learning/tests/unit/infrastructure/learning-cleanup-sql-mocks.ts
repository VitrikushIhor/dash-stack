import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';

type RawSqlCall = [TemplateStringsArray, ...unknown[]];

export function renderedCleanupSql(call: RawSqlCall | undefined): Prisma.Sql {
  if (call === undefined) throw new Error('Expected a raw SQL call');
  const [strings, ...values] = call;
  return Prisma.sql(strings, ...values);
}

export function createLearningCleanupSqlMocks() {
  const queryRaw = jest.fn<Promise<Array<{ backlog: boolean }>>, RawSqlCall>();
  const executeRaw = jest.fn<Promise<number>, RawSqlCall>();

  return {
    prisma: { $queryRaw: queryRaw, $executeRaw: executeRaw } as unknown as PrismaService,
    queryRaw,
    executeRaw,
    reset: () => {
      queryRaw.mockReset();
      executeRaw.mockReset();
    },
  };
}
