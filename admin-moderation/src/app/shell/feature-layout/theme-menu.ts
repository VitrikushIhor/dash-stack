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
  template: `
    <button
      hlmBtn
      variant="outline"
      size="icon"
      type="button"
      aria-label="Theme and palette"
      align="end"
      [hlmDropdownMenuTrigger]="menu"
    >
      <ng-icon [name]="theme.isDark() ? 'lucideMoon' : 'lucideSun'" aria-hidden="true" />
    </button>

    <ng-template #menu>
      <hlm-dropdown-menu class="w-40">
        <hlm-dropdown-menu-group>
          <hlm-dropdown-menu-label>Theme</hlm-dropdown-menu-label>
          @for (mode of modes; track mode) {
            <button
              hlmDropdownMenuRadio
              [checked]="theme.mode() === mode"
              (triggered)="theme.setMode(mode)"
            >
              {{ modeLabels[mode] }}
              <hlm-dropdown-menu-radio-indicator />
            </button>
          }
        </hlm-dropdown-menu-group>
        <hlm-dropdown-menu-separator />
        <hlm-dropdown-menu-group>
          <hlm-dropdown-menu-label>Palette</hlm-dropdown-menu-label>
          @for (palette of palettes; track palette) {
            <button
              hlmDropdownMenuRadio
              [checked]="theme.palette() === palette"
              (triggered)="theme.setPalette(palette)"
            >
              {{ paletteLabels[palette] }}
              <hlm-dropdown-menu-radio-indicator />
            </button>
          }
        </hlm-dropdown-menu-group>
      </hlm-dropdown-menu>
    </ng-template>
  `,
})
export class ThemeMenu {
  protected readonly theme = inject(ThemeStore)
  protected readonly modes = THEME_MODES
  protected readonly modeLabels = THEME_MODE_LABELS
  protected readonly palettes = PALETTES
  protected readonly paletteLabels = PALETTE_LABELS
}
