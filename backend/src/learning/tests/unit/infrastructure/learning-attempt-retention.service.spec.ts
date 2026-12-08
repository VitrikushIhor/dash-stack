import { PrismaService } from 'nestjs-prisma';
import { LearningAttemptRetentionService } from '../../../infrastructure/maintenance/learning-attempt-retention.service';

describe('LearningAttemptRetentionService', () => {
  const queryRaw = jest.fn<
    Promise<Array<{ backlog: boolean }>>,
    [TemplateStringsArray, ...unknown[]]
  >();
  const executeRaw = jest.fn<Promise<number>, [TemplateStringsArray, ...unknown[]]>();
  const prisma = { $queryRaw: queryRaw, $executeRaw: executeRaw } as unknown as PrismaService;

  beforeEach(() => {
    queryRaw.mockReset();
    executeRaw.mockReset();
  });

  it('should_check_for_only_erased_attempts_with_remaining_payloads', async () => {
    queryRaw.mockResolvedValue([{ backlog: true }]);
    const service = new LearningAttemptRetentionService(prisma);

    await expect(service.hasErasedPayloadBacklog()).resolves.toBe(true);

    const [query] = queryRaw.mock.calls[0] ?? [];
    expect(query?.join('')).toContain('"erased_at" IS NOT NULL');
    expect(query?.join('')).toContain('"answers" <> \'{}\'::jsonb');
  });

  it('should_run_a_bounded_skip_locked_payload_erasure_batch', async () => {
    executeRaw.mockResolvedValue(2);
    const service = new LearningAttemptRetentionService(prisma);

    await expect(service.run(20)).resolves.toBe(2);

    const [query, limit] = executeRaw.mock.calls[0] ?? [];
    expect(query?.join('')).toContain('FOR UPDATE SKIP LOCKED');
    expect(query?.join('')).toContain('"answers" = \'{}\'::jsonb');
    expect(limit).toBe(20);
  });

  it('should_reject_unbounded_retention_batches', async () => {
    const service = new LearningAttemptRetentionService(prisma);

    await expect(service.run(0)).rejects.toThrow('Invalid Learning attempt retention batch');
    await expect(service.run(101)).rejects.toThrow('Invalid Learning attempt retention batch');
    expect(executeRaw).not.toHaveBeenCalled();
  });
});
