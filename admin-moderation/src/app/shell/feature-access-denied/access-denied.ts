import { ChangeDetectionStrategy, Component } from '@angular/core'
import { StatePanel } from '../../shared/ui'

/** `/denied` (m20). AM2-F2 adds "Back to Dash Stack", AM2-F3 adds "Sign out". */
@Component({
  selector: 'am-access-denied',
  imports: [StatePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-muted/40 flex min-h-svh items-center justify-center p-5' },
  template: `
    <main class="w-full max-w-[30.25rem]">
      <am-state-panel
        kind="denied"
        title="Access denied"
        detail="Your account doesn’t have a moderation role. Ask a platform administrator."
      />
    </main>
  `,
})
export class AccessDenied {}
