import { CONTENT_KINDS, type ContentKind, type ContentReference } from './content-reference.model'

export const RECENTLY_OPENED_LIMIT = 10

/** One "Recently opened" entry, kept in this browser only. `openedAt` is an ISO date-time. */
export type RecentlyOpenedItem = ContentReference & {
  openedAt: string
  title?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isContentKind(value: unknown): value is ContentKind {
  return CONTENT_KINDS.some((kind) => kind === value)
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === 'string'
}

function isRecentlyOpenedItem(value: unknown): value is RecentlyOpenedItem {
  return (
    isRecord(value) &&
    isContentKind(value['kind']) &&
    typeof value['id'] === 'string' &&
    value['id'].length > 0 &&
    typeof value['openedAt'] === 'string' &&
    !Number.isNaN(Date.parse(value['openedAt'])) &&
    isOptionalString(value['exerciseId']) &&
    isOptionalString(value['title'])
  )
}

function sameContent(a: ContentReference, b: ContentReference): boolean {
  return a.kind === b.kind && a.id === b.id
}

/** Puts `item` first, drops an older entry for the same test or topic and keeps the newest 10. */
export function addRecentlyOpened(
  items: readonly RecentlyOpenedItem[],
  item: RecentlyOpenedItem
): RecentlyOpenedItem[] {
  const title = item.title ?? items.find((existing) => sameContent(existing, item))?.title
  const next: RecentlyOpenedItem = title === undefined ? item : { ...item, title }
  return [next, ...items.filter((existing) => !sameContent(existing, item))].slice(
    0,
    RECENTLY_OPENED_LIMIT
  )
}

/** Reads the stored list; anything malformed is skipped, so a bad value never breaks the page. */
export function parseRecentlyOpened(raw: string | null): RecentlyOpenedItem[] {
  if (raw === null) return []
  try {
    const value: unknown = JSON.parse(raw)
    return Array.isArray(value)
      ? value.filter(isRecentlyOpenedItem).slice(0, RECENTLY_OPENED_LIMIT)
      : []
  } catch {
    return []
  }
}
