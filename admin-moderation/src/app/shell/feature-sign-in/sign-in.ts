import { ChangeDetectionStrategy, Component } from '@angular/core'
import { HlmCardImports } from '@spartan-ng/helm/card'

/** Public `/sign-in` placeholder. The form lands in AM2-F3 (design README "Sign-in"). */
@Component({
  selector: 'am-sign-in',
  imports: [HlmCardImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-background flex min-h-svh items-center justify-center p-5' },
  template: `
    <main class="w-full max-w-sm">
      <section hlmCard>
        <div hlmCardHeader>
          <h1 hlmCardTitle>Sign in</h1>
          <p hlmCardDescription>For platform staff. Use your Dash Stack account.</p>
        </div>
      </section>
    </main>
  `,
})
export class SignIn {}
