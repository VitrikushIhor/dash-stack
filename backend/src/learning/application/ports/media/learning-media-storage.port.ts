import type { LearningMediaMimeType } from '../../../domain/topics/learning-media.types';

export interface LearningMediaStoragePort {
  write(input: {
    readonly key: string;
    readonly bytes: Buffer;
    readonly mimeType: LearningMediaMimeType;
  }): Promise<void>;
  read(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
}
