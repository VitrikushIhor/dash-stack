import { ChangeDetectionStrategy, Component, output } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideRefreshCw, lucideTriangleAlert } from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { HlmButton } from '@spartan-ng/helm/button'
import { LINEAGE_BLOCK_COPY } from '../model'

/** `scopeRevision` changed between pages (m09): loaded pages are mixed, Refresh starts again. */
@Component({
  selector: 'am-lineage-changed-alert',
  imports: [NgIcon, HlmAlertImports, HlmButton],
  providers: [provideIcons({ lucideRefreshCw, lucideTriangleAlert })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './lineage-changed-alert.html',
})
export class LineageChangedAlert {
  readonly refresh = output()

  protected readonly copy = LINEAGE_BLOCK_COPY
}
