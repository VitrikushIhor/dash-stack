import { ChangeDetectionStrategy, Component, input, output } from '@angular/core'
import { RouterLink } from '@angular/router'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
  lucideCircleAlert,
  lucideCircleCheck,
  lucideRefreshCw,
  lucideTriangleAlert,
} from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { HlmButton } from '@spartan-ng/helm/button'
import { LINEAGE_BLOCK_COPY } from '../model'

/** `blockedTestCount > 0` (m09): a new block is rejected until the open case is resolved. */
@Component({
  selector: 'am-lineage-blocked-alert',
  imports: [NgIcon, RouterLink, HlmAlertImports, HlmButton],
  providers: [provideIcons({ lucideCircleAlert, lucideCircleCheck })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div hlmAlert class="bg-destructive/10 border-destructive/20">
      <ng-icon name="lucideCircleAlert" class="text-destructive" aria-hidden="true" />
      <p hlmAlertTitle class="text-destructive font-semibold">{{ copy.alreadyBlockedTitle }}</p>
      <div class="col-start-2 flex flex-col items-start gap-2.5">
        <p hlmAlertDescription class="text-foreground text-[0.8125rem]">
          {{ copy.alreadyBlockedDetail(blockedTestCount()) }}
        </p>
        @if (resolveCasePath(); as path) {
          <a hlmBtn variant="outline" size="sm" class="bg-card" [routerLink]="path">
            <ng-icon name="lucideCircleCheck" aria-hidden="true" />
            {{ copy.resolveCase }}
          </a>
        }
      </div>
    </div>
  `,
})
export class LineageBlockedAlert {
  readonly blockedTestCount = input.required<number>()
  /** Router path of "Resolve a case…", or `null` when the role cannot resolve cases. */
  readonly resolveCasePath = input<string | null>(null)

  protected readonly copy = LINEAGE_BLOCK_COPY
}

/** `scopeRevision` changed between pages (m09): loaded pages are mixed, Refresh starts again. */
@Component({
  selector: 'am-lineage-changed-alert',
  imports: [NgIcon, HlmAlertImports, HlmButton],
  providers: [provideIcons({ lucideRefreshCw, lucideTriangleAlert })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div hlmAlert class="bg-warning/20 border-warning/30">
      <ng-icon name="lucideTriangleAlert" class="text-warning-foreground" aria-hidden="true" />
      <p hlmAlertTitle class="text-warning-foreground font-semibold">
        {{ copy.lineageChangedTitle }}
      </p>
      <div class="col-start-2 flex flex-col items-start gap-2.5">
        <p hlmAlertDescription class="text-foreground text-[0.8125rem]">
          {{ copy.lineageChangedDetail }}
        </p>
        <button
          hlmBtn
          type="button"
          variant="outline"
          size="sm"
          class="bg-card"
          (click)="refresh.emit()"
        >
          <ng-icon name="lucideRefreshCw" aria-hidden="true" />
          {{ copy.refresh }}
        </button>
      </div>
    </div>
  `,
})
export class LineageChangedAlert {
  readonly refresh = output()

  protected readonly copy = LINEAGE_BLOCK_COPY
}
