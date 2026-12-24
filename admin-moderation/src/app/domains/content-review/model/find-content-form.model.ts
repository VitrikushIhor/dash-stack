import { CONTENT_KINDS, type ContentKind } from './content-reference.model'

export type FindContentModel = { reference: string; kind: string; reason: string }

export const DEFAULT_KIND: ContentKind = 'test'

export function toContentKind(value: string): ContentKind {
  return CONTENT_KINDS.find((kind) => kind === value) ?? DEFAULT_KIND
}
