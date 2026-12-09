import { PrismaService } from 'nestjs-prisma';

export function createLearningCleanupSqlMocks() {
  const queryRaw = jest.fn<
    Promise<Array<{ backlog: boolean }>>,
    [TemplateStringsArray, ...unknown[]]
  >();
  const executeRaw = jest.fn<Promise<number>, [TemplateStringsArray, ...unknown[]]>();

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
