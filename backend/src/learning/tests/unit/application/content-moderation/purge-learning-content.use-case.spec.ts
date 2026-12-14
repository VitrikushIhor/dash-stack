import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import type {
  PurgeLearningContentCommand,
  PurgeLearningContentRequest,
} from '../../../../application/commands/content-moderation/purge-learning-content.command';
import type { PurgedLearningContent } from '../../../../application/dto/content-moderation/purged-learning-content';
import type { LearningContentPurgePort } from '../../../../application/ports/content-moderation/learning-content-purge.port';
import { PurgeLearningContentUseCase } from '../../../../application/use-cases/content-moderation/purge-learning-content.use-case';

describe('PurgeLearningContentUseCase', () => {
  const request: PurgeLearningContentRequest = {
    actorUserId: 'admin-1',
    targetKind: 'TEST',
    targetId: 'test-1',
    reason: 'Illegal content confirmed by legal review',
    confirmation: 'CONFIRM_LEARNING_CONTENT_PERMANENT_DELETION',
    idempotencyKey: '0f8c6a8e-34b4-4b5e-9d3f-7f1f1d1c2b3a',
    requestId: '6f1e2d3c-4b5a-4987-8a6b-5c4d3e2f1a0b',
  };
  const purged: PurgedLearningContent = {
    targetKind: 'TEST',
    targetId: 'test-1',
    purgedAt: new Date('2026-12-12T00:00:00.000Z'),
    purgedTestCount: 1,
    deletedAttemptCount: 3,
  };
  let purge: jest.Mocked<LearningContentPurgePort>;
  let useCase: PurgeLearningContentUseCase;

  beforeEach(() => {
    purge = {
      purge: jest.fn<Promise<PurgedLearningContent>, [PurgeLearningContentCommand]>(),
    };
    purge.purge.mockResolvedValue(purged);
    useCase = new PurgeLearningContentUseCase(purge);
  });

  describe('success', () => {
    it('should_purge_a_confirmed_target_with_actor_and_idempotency_context', async () => {
      await expect(useCase.execute(request)).resolves.toEqual(purged);
      expect(purge.purge).toHaveBeenCalledWith({
        actorUserId: request.actorUserId,
        targetKind: 'TEST',
        targetId: request.targetId,
        reason: request.reason,
        idempotencyKey: request.idempotencyKey,
        requestId: request.requestId,
      });
    });

    it('should_accept_a_topic_target', async () => {
      await useCase.execute({ ...request, targetKind: 'TOPIC', targetId: 'topic-1' });
      expect(purge.purge).toHaveBeenCalledWith(
        expect.objectContaining({ targetKind: 'TOPIC', targetId: 'topic-1' }),
      );
    });
  });

  describe('validation error', () => {
    it.each<[string, Partial<PurgeLearningContentRequest>]>([
      ['an unknown target kind', { targetKind: 'LINEAGE' }],
      ['a missing confirmation', { confirmation: 'CONFIRM' }],
      ['a reason outside the moderation policy', { reason: 'short' }],
      ['an empty target id', { targetId: ' ' }],
      ['a non uuid idempotency key', { idempotencyKey: 'key-1' }],
    ])('should_reject_%s_without_purging', async (_case, override) => {
      await expect(useCase.execute({ ...request, ...override })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(purge.purge).not.toHaveBeenCalled();
    });
  });
});
