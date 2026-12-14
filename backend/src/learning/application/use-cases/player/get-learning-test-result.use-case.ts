import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import type {
  LearningTestResultReaderPort,
  ReadLearningTestResultCommand,
} from '../../ports/player/learning-test-result-reader.port';
import { toLearningTestResult } from '../../projections/player/to-learning-test-result';

export class GetLearningTestResultUseCase {
  constructor(private readonly reader: LearningTestResultReaderPort) {}

  async execute(input: ReadLearningTestResultCommand) {
    if (!input.attemptId || input.attemptId.length > 256) {
      throw new BadRequestException(LEARNING_ERRORS.LEARNING_ATTEMPT_EXPIRED);
    }
    return toLearningTestResult(await this.reader.read(input));
  }

  async latest(input: { readonly testId: string; readonly actorUserId: string }) {
    if (!input.testId || input.testId.length > 256) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_TEST_ID);
    }
    const snapshot = await this.reader.latest(input.testId, input.actorUserId);
    return snapshot === null ? null : toLearningTestResult(snapshot);
  }
}
