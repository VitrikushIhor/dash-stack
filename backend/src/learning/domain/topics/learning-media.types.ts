export const LEARNING_MEDIA_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type LearningMediaMimeType = (typeof LEARNING_MEDIA_MIME_TYPES)[number];

export const LEARNING_MEDIA_STATE = {
  UPLOADING: 'UPLOADING',
  READY: 'READY',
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
} as const;
