import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core'
import { RouterLink } from '@angular/router'
import { HlmBadge } from '@spartan-ng/helm/badge'
import { HlmButton } from '@spartan-ng/helm/button'
import { formatRelativeTime } from '../../../shared/util'
import {
  CONTENT_KIND_LABELS,
  FIND_CONTENT_COPY,
  reviewNavigation,
  type RecentlyOpenedItem,
} from '../model'
import { middleId } from './short-id'
import { RecentRow } from './recently-opened-list.model'

/** "Recently opened · this browser only" (m01): kind, title or ID link, short ID and when. */
@Component({
  selector: 'am-recently-opened-list',
  imports: [RouterLink, HlmBadge, HlmButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col' },
  templateUrl: './recently-opened-list.html',
})
export class RecentlyOpenedList {
  readonly items = input.required<readonly RecentlyOpenedItem[]>()
  /** Reference time for "2 hours ago"; the page passes the time it was opened. */
  readonly now = input.required<Date>()
  readonly opened = output<RecentlyOpenedItem>()
  readonly cleared = output()

  protected readonly copy = FIND_CONTENT_COPY

  protected readonly rows = computed<RecentRow[]>(() =>
    this.items().map((item) => {
      const { commands, queryParams } = reviewNavigation(item)
      return {
        item,
        key: `${item.kind}:${item.id}`,
        kindLabel: CONTENT_KIND_LABELS[item.kind],
        commands,
        queryParams,
        shortId: middleId(item.id),
        openedAt: item.openedAt,
        openedAgo: formatRelativeTime(new Date(item.openedAt), this.now()),
      }
    })
  )
}
