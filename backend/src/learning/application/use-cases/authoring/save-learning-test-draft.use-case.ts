import { BadRequestException } from '@common/exceptions/domain.exception';
import { type SaveLearningTestDraftCommand } from '../../commands/authoring/save-learning-test-draft.command';
import {
  type LearningTestDraftRepositoryPort,
  type SavedLearningTestDraft,
} from '../../ports/authoring/learning-test-draft.repository.port';
import { parseLearningTestDraft } from '../../validation/authoring/learning-test-draft.schema';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';

export class SaveLearningTestDraftUseCase {
  constructor(private readonly repository: LearningTestDraftRepositoryPort) {}

  async execute(command: SaveLearningTestDraftCommand): Promise<SavedLearningTestDraft> {
    if (!Number.isSafeInteger(command.expectedRevision) || command.expectedRevision < 0) {
      throw new BadRequestException(LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE);
    }

    const content = parseLearningTestDraft(command.content);

    return this.repository.saveOwnedDraft({
      testId: command.testId,
      actorUserId: command.actorUserId,
      expectedRevision: command.expectedRevision,
      content,
    });
  }
}
