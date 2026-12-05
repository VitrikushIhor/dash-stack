import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { StorageValidationException } from './exceptions/storage.exception';
import { STORAGE_ERRORS } from './exceptions/storage-errors';
import type { UploadFileDto } from './interfaces/storage.interface';

export function resolveUploadKey(input: UploadFileDto): string {
  const folderSegments = input.folder.split('/');
  if (
    folderSegments.length === 0 ||
    folderSegments.some((segment) => !/^[A-Za-z0-9_-]+$/.test(segment))
  ) {
    throw new StorageValidationException(STORAGE_ERRORS.INVALID_STORAGE_KEY);
  }

  if (input.key === undefined) {
    const extension = extname(input.originalName).toLowerCase();
    const safeExtension = /^\.[a-z0-9]+$/.test(extension) ? extension : '';
    return `${input.folder}/${randomUUID()}${safeExtension}`;
  }

  const prefix = `${input.folder}/`;
  const fileName = input.key.startsWith(prefix) ? input.key.slice(prefix.length) : '';
  if (!/^[A-Za-z0-9_-]+\.[a-z0-9]+$/.test(fileName)) {
    throw new StorageValidationException(STORAGE_ERRORS.INVALID_STORAGE_KEY);
  }
  return input.key;
}
