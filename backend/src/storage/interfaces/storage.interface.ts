export const STORAGE_PROVIDER = 'STORAGE_PROVIDER';

export interface IStorageProvider {
  upload(dto: UploadFileDto): Promise<StorageUploadResult>;
  delete(key: string): Promise<void>;
  read(key: string): Promise<Buffer>;
  getPublicUrl(key: string): string;
}

export interface UploadFileDto {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  folder: string;
  key?: string;
  abortSignal?: AbortSignal;
}

export interface StorageUploadResult {
  key: string;
  url: string;
  size: number;
  mimeType: string;
}
