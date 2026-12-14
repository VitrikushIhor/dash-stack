import type { ProcessedLearningImage } from '../../../domain/topics/learning-media.types';

export interface LearningImageProcessorPort {
  process(input: Buffer): Promise<ProcessedLearningImage>;
}
