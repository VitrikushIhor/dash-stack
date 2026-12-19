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

type RecentRow = {
  item: RecentlyOpenedItem
  key: string
  kindLabel: string
  commands: readonly string[]
  queryParams: Record<string, string>
  shortId: string
  openedAt: string
  openedAgo: string
}

/** "Recently opened · this browser only" (m01): kind, title or ID link, short ID and when. */
@Component({
  selector: 'am-recently-opened-list',
  imports: [RouterLink, HlmBadge, HlmButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col' },
  template: `
    <div class="flex items-center justify-between gap-3 pb-1.5">
      <h3 id="am-recently-opened-title" class="text-[0.8125rem]">
        <span class="font-semibold">{{ copy.recentTitle }}</span>
        <span class="text-muted-foreground"> · {{ copy.recentNote }}</span>
      </h3>
      <button
        hlmBtn
        type="button"
        variant="ghost"
        size="sm"
        aria-describedby="am-recently-opened-title"
        (click)="cleared.emit()"
      >
        {{ copy.recentClear }}
      </button>
    </div>
    <ul aria-labelledby="am-recently-opened-title" class="flex flex-col">
      @for (row of rows(); track row.key) {
        <li class="border-border flex min-w-0 items-center gap-3 border-t py-2.5">
          <span hlmBadge variant="secondary" class="rounded-md">{{ row.kindLabel }}</span>
          <a
            class="text-foreground focus-visible:ring-ring/50 min-w-0 truncate rounded-sm text-sm underline underline-offset-4 outline-none focus-visible:ring-3"
            [class.font-mono]="!row.item.title"
            [routerLink]="row.commands"
            [queryParams]="row.queryParams"
            (click)="opened.emit(row.item)"
          >
            {{ row.item.title ?? row.item.id }}
          </a>
          <span class="ms-auto flex shrink-0 items-center gap-3">
            @if (row.item.title) {
              <code class="text-foreground font-mono text-xs" [attr.title]="row.item.id">{{
                row.shortId
              }}</code>
            }
            <time class="text-muted-foreground text-xs" [attr.datetime]="row.openedAt">{{
              row.openedAgo
            }}</time>
          </span>
        </li>
      }
    </ul>
  `,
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
