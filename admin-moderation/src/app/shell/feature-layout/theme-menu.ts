import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideMoon, lucideSun } from '@ng-icons/lucide'
import { HlmButtonImports } from '@spartan-ng/helm/button'
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu'
import { ThemeStore } from '../data'
import { PALETTES, PALETTE_LABELS, THEME_MODES, THEME_MODE_LABELS } from '../model'

/** "Theme and palette" button in the header (m01–m03); also used by the sign-in page. */
@Component({
  selector: 'am-theme-menu',
  imports: [NgIcon, HlmButtonImports, HlmDropdownMenuImports],
  providers: [provideIcons({ lucideSun, lucideMoon })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './theme-menu.html',
})
export class ThemeMenu {
  protected readonly theme = inject(ThemeStore)
  protected readonly modes = THEME_MODES
  protected readonly modeLabels = THEME_MODE_LABELS
  protected readonly palettes = PALETTES
  protected readonly paletteLabels = PALETTE_LABELS
}
