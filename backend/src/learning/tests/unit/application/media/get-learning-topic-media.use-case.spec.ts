import {
  InternalErrorException,
  NotFoundException,
} from '../../../../../common/exceptions/domain.exception';
import type { LearningOperationTicketClaims } from '../../../../application/ports/learning-operation-ticket.port';
import type { LearningMediaStoragePort } from '../../../../application/ports/media/learning-media-storage.port';
import type { LearningTopicOpeningTicketPort } from '../../../../application/ports/player/learning-topic-opening-ticket.port';
import type { LearningTopicMediaRepositoryPort } from '../../../../application/ports/media/learning-topic-media.repository.port';
import { GetLearningTopicMediaUseCase } from '../../../../application/use-cases/media/get-learning-topic-media.use-case';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';

describe('GetLearningTopicMediaUseCase', () => {
  const input = {
    topicId: 'topic-1',
    assetId: 'asset-1',
    ticket: 'signed-topic-opening-ticket',
  };
  const claims: LearningOperationTicketClaims = {
    ticketVersion: 1,
    keyVersion: 'key-1',
    principalKind: 'GUEST',
    principalId: 'guest-1',
    operationName: 'OPEN_TOPIC',
    resourceId: input.topicId,
    nonce: 'nonce-1',
    payloadHash: 'payload-hash',
    issuedAt: 1,
    admissionDeadline: 10,
  };
  const bytes = Buffer.from('private image');

  function dependencies() {
    const tickets: jest.Mocked<LearningTopicOpeningTicketPort> = {
      issueTopicOpeningTicket: jest.fn(),
      verifyTopicOpeningTicket: jest.fn(),
      verifyTopicOpeningCapability: jest.fn().mockReturnValue(claims),
    };
    const repository: jest.Mocked<LearningTopicMediaRepositoryPort> = {
      findReadableInOpenedTopic: jest.fn(),
    };
    const storage: jest.Mocked<LearningMediaStoragePort> = {
      write: jest.fn(),
      read: jest.fn().mockResolvedValue(bytes),
      delete: jest.fn(),
    };
    return {
      tickets,
      repository,
      storage,
      useCase: new GetLearningTopicMediaUseCase(tickets, repository, storage),
    };
  }

  it('should_read_only_media_referenced_by_the_opened_topic_ticket', async () => {
    const { tickets, repository, storage, useCase } = dependencies();
    repository.findReadableInOpenedTopic.mockResolvedValue({
      id: input.assetId,
      storageKey: 'files/learning/asset-1.png',
      mimeType: 'image/png',
      byteSize: bytes.length,
      width: 2,
      height: 2,
    });

    await expect(useCase.execute(input)).resolves.toEqual({ mimeType: 'image/png', bytes });
    expect(tickets.verifyTopicOpeningCapability).toHaveBeenCalledWith(
      input.ticket,
      input.topicId,
      expect.any(Number),
      { allowExpiredForReceiptReplay: true },
    );
    expect(repository.findReadableInOpenedTopic).toHaveBeenCalledWith({
      topicId: input.topicId,
      assetId: input.assetId,
      claims,
    });
    expect(storage.read).toHaveBeenCalledWith('files/learning/asset-1.png');
  });

  it('should_hide_media_not_referenced_by_the_opened_topic', async () => {
    const { repository, storage, useCase } = dependencies();
    repository.findReadableInOpenedTopic.mockResolvedValue(null);

    await expect(useCase.execute(input)).rejects.toThrow(NotFoundException);
    await expect(useCase.execute(input)).rejects.toThrow(LEARNING_ERRORS.LEARNING_MEDIA_NOT_FOUND);
    expect(storage.read).not.toHaveBeenCalled();
  });

  it('should_reject_stored_bytes_that_do_not_match_the_asset_record', async () => {
    const { repository, useCase } = dependencies();
    repository.findReadableInOpenedTopic.mockResolvedValue({
      id: input.assetId,
      storageKey: 'files/learning/asset-1.png',
      mimeType: 'image/png',
      byteSize: bytes.length + 1,
      width: 2,
      height: 2,
    });

    await expect(useCase.execute(input)).rejects.toThrow(InternalErrorException);
  });
});
