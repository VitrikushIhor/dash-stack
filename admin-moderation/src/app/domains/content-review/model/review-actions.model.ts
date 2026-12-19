import type { ContentKind } from './content-reference.model'

/**
 * Query parameters that prefill the permanent deletion form (`/deletion`, AM5-F2). Domains never
 * import each other, so this is a router contract: `kind` is `test` or `topic`, `targetId` the ID.
 */
export const PURGE_TARGET_QUERY_PARAMS = { kind: 'kind', targetId: 'targetId' } as const

export const PURGE_PATH = '/deletion'

export type RouterLinkTarget = { commands: readonly string[]; queryParams: Record<string, string> }

export function purgeTargetLink(kind: ContentKind, id: string): RouterLinkTarget {
  return {
    commands: [PURGE_PATH],
    queryParams: {
      [PURGE_TARGET_QUERY_PARAMS.kind]: kind,
      [PURGE_TARGET_QUERY_PARAMS.targetId]: id,
    },
  }
}

/** `/tests/:testId/lineage` (AM4-F1). */
export function lineagePreviewLink(testId: string): RouterLinkTarget {
  return { commands: ['/tests', testId, 'lineage'], queryParams: {} }
}
