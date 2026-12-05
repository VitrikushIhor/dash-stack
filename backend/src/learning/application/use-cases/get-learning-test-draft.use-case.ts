import { GetLearningTestDraftCommand } from '../commands/get-learning-test-draft.command';
import { LearningTestDraftView } from '../dto/learning-test-draft-view';
import { LearningTestDraftReaderPort } from '../ports/learning-test-draft-reader.port';

export class GetLearningTestDraftUseCase {
  constructor(private readonly reader: LearningTestDraftReaderPort) {}

  async execute(command: GetLearningTestDraftCommand): Promise<LearningTestDraftView> {
    return this.reader.getOwnedDraft({
      testId: command.testId,
      actorUserId: command.actorUserId,
    });
  }
}
