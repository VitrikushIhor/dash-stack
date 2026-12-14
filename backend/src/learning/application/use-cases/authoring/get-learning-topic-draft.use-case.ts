import type { GetLearningTopicDraftCommand } from '../../commands/authoring/get-learning-topic-draft.command';
import type { LearningTopicDraftView } from '../../dto/authoring/learning-topic-draft-view';
import type { LearningTopicDraftReaderPort } from '../../ports/authoring/learning-topic-draft-reader.port';

export class GetLearningTopicDraftUseCase {
  constructor(private readonly reader: LearningTopicDraftReaderPort) {}

  execute(command: GetLearningTopicDraftCommand): Promise<LearningTopicDraftView> {
    return this.reader.getOwnedDraft({
      topicId: command.topicId,
      actorUserId: command.actorUserId,
    });
  }
}
