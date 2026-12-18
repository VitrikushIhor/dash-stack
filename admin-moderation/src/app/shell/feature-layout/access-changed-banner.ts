import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { Router } from '@angular/router'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideTriangleAlert } from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { HlmButton } from '@spartan-ng/helm/button'
import { AccessStore } from '../data'
import { HOME_PATH } from '../model'

/**
 * Access-lost banner (m20, logic map §8.3): a role error closed the privileged page; the session
 * is kept. It disappears on "Go to Find content" or when the user opens another page.
 */
@Component({
  selector: 'am-access-changed-banner',
  imports: [NgIcon, HlmAlertImports, HlmButton],
  providers: [provideIcons({ lucideTriangleAlert })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div hlmAlert class="bg-warning/20 border-warning-foreground/20 text-warning-foreground">
      <ng-icon name="lucideTriangleAlert" aria-hidden="true" />
      <h2 hlmAlertTitle class="font-semibold">
        Your moderation access changed. Some sections are no longer available.
      </h2>
      <p hlmAlertDescription class="text-foreground">
        The page you were on was closed. You are still signed in.
      </p>
      <div class="text-foreground col-start-2 mt-2">
        <button hlmBtn type="button" variant="outline" size="sm" (click)="goToFindContent()">
          Go to Find content
        </button>
      </div>
    </div>
  `,
})
export class AccessChangedBanner {
  private readonly access = inject(AccessStore)
  private readonly router = inject(Router)

  protected goToFindContent(): void {
    this.access.dismissAccessChanged()
    void this.router.navigateByUrl(HOME_PATH)
  }
}
