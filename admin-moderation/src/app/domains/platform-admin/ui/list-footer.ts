import { ChangeDetectionStrategy, Component, input, output } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideRotateCw } from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { HlmButton } from '@spartan-ng/helm/button'

/**
 * Footer of a paged list: a failed later page shows an alert with retry (the rows stay), otherwise
 * an explicit "Load more" button while more pages exist. Both list screens use it.
 */
@Component({
  selector: 'am-list-footer',
  imports: [NgIcon, HlmAlertImports, HlmButton],
  providers: [provideIcons({ lucideRotateCw })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './list-footer.html',
})
export class ListFooter {
  readonly hasError = input(false)
  readonly hasNextPage = input(false)
  readonly isPending = input(false)
  readonly errorTitle = input.required<string>()
  readonly errorDetail = input.required<string>()
  readonly retryLabel = input.required<string>()
  readonly loadMoreLabel = input.required<string>()

  readonly retry = output<void>()
  readonly loadMore = output<void>()
}
