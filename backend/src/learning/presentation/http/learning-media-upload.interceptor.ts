import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { LEARNING_MEDIA_LIMITS } from '../../domain/topics/learning-media.types';

export const LearningMediaUploadInterceptor = FileInterceptor('file', {
  storage: memoryStorage(),
  limits: {
    fileSize: LEARNING_MEDIA_LIMITS.MAX_UPLOAD_BYTES,
    files: 1,
    fields: 0,
    parts: 1,
  },
});
