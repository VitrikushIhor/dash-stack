import { GetLearningTestDraftCommand } from '../../commands/authoring/get-learning-test-draft.command';
import { LearningTestDraftView } from '../../dto/authoring/learning-test-draft-view';
import { LearningTestDraftReaderPort } from '../../ports/authoring/learning-test-draft-reader.port';

export class GetLearningTestDraftUseCase {
  constructor(private readonly reader: LearningTestDraftReaderPort) {}

  async execute(command: GetLearningTestDraftCommand): Promise<LearningTestDraftView> {
    return this.reader.getOwnedDraft({
      testId: command.testId,
      actorUserId: command.actorUserId,
    });
  }
}
