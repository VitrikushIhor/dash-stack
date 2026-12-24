import { type RecentlyOpenedItem } from '../model'

export type RecentRow = {
  item: RecentlyOpenedItem
  key: string
  kindLabel: string
  commands: readonly string[]
  queryParams: Record<string, string>
  shortId: string
  openedAt: string
  openedAgo: string
}
