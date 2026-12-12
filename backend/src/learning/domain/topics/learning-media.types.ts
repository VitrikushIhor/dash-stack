// Supported decoded image formats with the MIME type and file extension each is stored with.
export const LEARNING_MEDIA_FORMATS = {
  jpeg: { mimeType: 'image/jpeg', extension: 'jpg' },
  png: { mimeType: 'image/png', extension: 'png' },
  webp: { mimeType: 'image/webp', extension: 'webp' },
} as const;
export type LearningMediaFormat = keyof typeof LEARNING_MEDIA_FORMATS;
export type LearningMediaMimeType =
  (typeof LEARNING_MEDIA_FORMATS)[LearningMediaFormat]['mimeType'];

export const LEARNING_MEDIA_STORAGE_FOLDER = 'files/learning';

export const LEARNING_MEDIA_STATE = {
  UPLOADING: 'UPLOADING',
  READY: 'READY',
  DELETING: 'DELETING',
} as const;

export type ProcessedLearningImage = {
  readonly bytes: Buffer;
  readonly mimeType: LearningMediaMimeType;
  readonly width: number;
  readonly height: number;
};

export type LearningMediaAsset = {
  readonly id: string;
  readonly storageKey: string;
  readonly mimeType: LearningMediaMimeType;
  readonly byteSize: number;
  readonly width: number;
  readonly height: number;
};

export const LEARNING_MEDIA_LIMITS = {
  MAX_UPLOAD_BYTES: 5_242_880,
  MAX_DIMENSION: 4_096,
  MAX_PIXELS: 16_000_000,
  UPLOAD_LEASE_HOURS: 24,
  UPLOAD_TIMEOUT_MS: 30_000,
  UPLOADS_PER_WINDOW: 10,
  UPLOAD_RATE_WINDOW_MS: 60_000,
  TOPIC_READS_PER_WINDOW: 120,
  TOPIC_READ_RATE_WINDOW_MS: 60_000,
  MODERATION_READS_PER_WINDOW: 20,
  MODERATION_READ_RATE_WINDOW_MS: 60_000,
  CLEANUP_CLAIM_LEASE_HOURS: 1,
  MAX_CLEANUP_BATCH_SIZE: 100,
} as const;

export function isLearningMediaFormat(format: string | undefined): format is LearningMediaFormat {
  return format !== undefined && Object.keys(LEARNING_MEDIA_FORMATS).includes(format);
}

export function isLearningMediaMimeType(value: string): value is LearningMediaMimeType {
  return Object.values(LEARNING_MEDIA_FORMATS).some((format) => format.mimeType === value);
}

export function learningMediaStorageKey(id: string, mimeType: LearningMediaMimeType): string {
  const format = Object.values(LEARNING_MEDIA_FORMATS).find(
    (candidate) => candidate.mimeType === mimeType,
  );
  return `${LEARNING_MEDIA_STORAGE_FOLDER}/${id}.${format?.extension}`;
}
