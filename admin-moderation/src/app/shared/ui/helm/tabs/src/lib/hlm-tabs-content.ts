import { Directive, input } from '@angular/core'
import { BrnTabsContent } from '@spartan-ng/brain/tabs'
import { classes } from '@spartan-ng/helm/utils'

@Directive({
  selector: '[hlmTabsContent]',
  exportAs: 'hlmTabsContent',
  hostDirectives: [{ directive: BrnTabsContent, inputs: ['brnTabsContent: hlmTabsContent'] }],
  host: {
    'data-slot': 'tabs-content',
  },
})
export class HlmTabsContent {
  public readonly contentFor = input.required<string>({ alias: 'hlmTabsContent' })

  constructor() {
    classes(
      () =>
        'focus-visible:outline-ring flex-1 rounded-md text-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2'
    )
  }
}
