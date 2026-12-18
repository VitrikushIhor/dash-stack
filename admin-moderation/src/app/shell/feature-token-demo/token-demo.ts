import { DOCUMENT } from '@angular/common'
import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideShieldCheck, lucideTrash2 } from '@ng-icons/lucide'
import { HlmBadgeImports } from '@spartan-ng/helm/badge'
import { HlmButtonImports } from '@spartan-ng/helm/button'
import { HlmCardImports } from '@spartan-ng/helm/card'
import { UiKitDemo } from './ui-kit-demo'

const PALETTES = ['indigo', 'teal'] as const
type Palette = (typeof PALETTES)[number]

function isPalette(value: string | undefined): value is Palette {
  return PALETTES.some((palette) => palette === value)
}

/** Temporary token check for AM0-T2 (`/demo?theme=dark&palette=teal`). Removed in AM2-F1. */
@Component({
  selector: 'am-token-demo',
  imports: [NgIcon, HlmBadgeImports, HlmButtonImports, HlmCardImports, UiKitDemo],
  providers: [provideIcons({ lucideShieldCheck, lucideTrash2 })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-h-svh bg-muted/40 p-8' },
  template: `
    <section hlmCard class="mx-auto max-w-2xl">
      <div hlmCardHeader>
        <h1 hlmCardTitle class="flex items-center gap-2">
          <ng-icon name="lucideShieldCheck" class="text-primary" />
          Dash Stack · Learning moderation
        </h1>
        <p hlmCardDescription>Token check: Blue, Indigo and Teal in light and dark.</p>
      </div>
      <div hlmCardContent class="flex flex-col gap-6">
        <div class="flex flex-wrap items-center gap-2">
          <button hlmBtn>Open review</button>
          <button hlmBtn variant="secondary">Secondary</button>
          <button hlmBtn variant="outline">Cancel</button>
          <button hlmBtn variant="ghost">Ghost</button>
          <button hlmBtn variant="link">Link</button>
          <button hlmBtn variant="destructive">
            <ng-icon name="lucideTrash2" />
            Block lineage
          </button>
          <button hlmBtn disabled>Disabled</button>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <span hlmBadge>Moderator</span>
          <span hlmBadge variant="secondary">Version 3</span>
          <span hlmBadge variant="outline">Public</span>
          <span hlmBadge variant="destructive">Restricted</span>
          <span hlmBadge class="bg-success/10 text-success-foreground">Resolved</span>
          <span hlmBadge class="bg-warning/20 text-warning-foreground">Open case</span>
        </div>
        <p class="text-muted-foreground text-sm">Muted text on the card background.</p>
      </div>
    </section>
    <am-ui-kit-demo />
  `,
})
export class TokenDemo {
  readonly theme = input<string>()
  readonly palette = input<string>()

  private readonly root = inject(DOCUMENT).documentElement

  constructor() {
    effect(() => {
      this.root.classList.toggle('dark', this.theme() === 'dark')
      const palette = this.palette()
      if (isPalette(palette)) this.root.dataset['palette'] = palette
      else delete this.root.dataset['palette']
    })
  }
}
