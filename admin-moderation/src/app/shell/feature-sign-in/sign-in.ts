import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  effect,
  inject,
  Injector,
  input,
  signal,
  untracked,
} from '@angular/core'
import { FormField, disabled, email, form, required } from '@angular/forms/signals'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCircleAlert, lucideLoaderCircle, lucideShield } from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmCardImports } from '@spartan-ng/helm/card'
import { HlmFieldImports } from '@spartan-ng/helm/field'
import { HlmInput } from '@spartan-ng/helm/input'
import { MAIN_APP_URL } from '../data'
import { ThemeMenu } from '../feature-layout'
import { FORGOT_PASSWORD_PATH, SIGN_IN_COPY, signInErrorCopy } from '../model'
import { SignInStore } from './sign-in-store'

type SignInModel = { email: string; password: string }

const EMPTY_MODEL: SignInModel = { email: '', password: '' }

/**
 * Public `/sign-in` page (design README "Sign-in", ARCHITECTURE.md §9.1): email and password only.
 * `returnUrl` is bound from the query string and checked by `safeReturnUrl` after success.
 */
@Component({
  selector: 'am-sign-in',
  imports: [
    FormField,
    NgIcon,
    HlmAlertImports,
    HlmButton,
    HlmCardImports,
    HlmFieldImports,
    HlmInput,
    ThemeMenu,
  ],
  providers: [SignInStore, provideIcons({ lucideCircleAlert, lucideLoaderCircle, lucideShield })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-background relative flex min-h-svh flex-col items-center justify-center p-5' },
  template: `
    <am-theme-menu class="absolute end-4 top-4" />
    <main class="flex w-full max-w-sm flex-col gap-6">
      <div class="flex items-center justify-center gap-2.5">
        <span
          class="bg-sidebar-primary text-sidebar-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-lg"
          aria-hidden="true"
        >
          <ng-icon name="lucideShield" class="text-lg" />
        </span>
        <span class="flex flex-col leading-tight">
          <strong class="text-sm font-semibold">Dash Stack</strong>
          <span class="text-muted-foreground text-xs">Learning moderation</span>
        </span>
      </div>

      <section hlmCard>
        <div hlmCardHeader>
          <h1 hlmCardTitle class="text-lg font-semibold">{{ copy.title }}</h1>
          <p hlmCardDescription>{{ copy.description }}</p>
        </div>
        <div hlmCardContent>
          <form
            novalidate
            class="flex flex-col gap-4"
            [attr.aria-busy]="store.isPending() || null"
            (submit)="submit($event)"
          >
            <hlm-field class="gap-1.5">
              <label hlmFieldLabel for="am-sign-in-email">{{ copy.emailLabel }}</label>
              <input
                hlmInput
                id="am-sign-in-email"
                type="email"
                autocomplete="username"
                spellcheck="false"
                [formField]="signInForm.email"
              />
              <hlm-field-error>{{ copy.invalidEmail }}</hlm-field-error>
            </hlm-field>

            <hlm-field class="gap-1.5">
              <label hlmFieldLabel for="am-sign-in-password">{{ copy.passwordLabel }}</label>
              <input
                hlmInput
                id="am-sign-in-password"
                type="password"
                autocomplete="current-password"
                [formField]="signInForm.password"
              />
              <hlm-field-error>{{ copy.missingPassword }}</hlm-field-error>
              <a
                class="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 self-start rounded-sm text-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3"
                [href]="forgotPasswordUrl"
              >
                {{ copy.forgotPassword }}
              </a>
            </hlm-field>

            @if (errorCopy(); as error) {
              <div hlmAlert variant="destructive">
                <ng-icon name="lucideCircleAlert" aria-hidden="true" />
                <h2 hlmAlertTitle>{{ error.title }}</h2>
                @if (error.detail) {
                  <p hlmAlertDescription>{{ error.detail }}</p>
                }
              </div>
            }

            <button
              hlmBtn
              type="submit"
              class="w-full"
              [attr.aria-busy]="store.isPending() || null"
              [attr.aria-disabled]="store.isPending() || null"
            >
              @if (store.isPending()) {
                <ng-icon
                  name="lucideLoaderCircle"
                  class="motion-safe:animate-spin"
                  aria-hidden="true"
                />
                {{ copy.submitting }}
              } @else {
                {{ copy.submit }}
              }
            </button>
          </form>
        </div>
      </section>
    </main>
  `,
})
export class SignIn {
  protected readonly store = inject(SignInStore)
  protected readonly copy = SIGN_IN_COPY
  protected readonly forgotPasswordUrl = `${inject(MAIN_APP_URL)}${FORGOT_PASSWORD_PATH}`

  /** `?returnUrl=` (router input binding); only a safe internal path is followed (§9.1). */
  readonly returnUrl = input<string>()

  private readonly model = signal<SignInModel>(EMPTY_MODEL)
  protected readonly signInForm = form(this.model, (path) => {
    required(path.email, { message: SIGN_IN_COPY.invalidEmail })
    email(path.email, { message: SIGN_IN_COPY.invalidEmail })
    required(path.password, { message: SIGN_IN_COPY.missingPassword })
    disabled(path, { when: () => this.store.isPending() })
  })

  protected readonly errorCopy = computed(() => {
    const error = this.store.error()
    return error === null ? null : signInErrorCopy(error)
  })

  constructor() {
    afterNextRender(() => this.signInForm.email().focusBoundControl())

    // README "Sign-in": after a failure the typed email stays and the password is cleared. The
    // locked form blurred the focused field, so focus returns to Password once it is enabled again.
    const injector = inject(Injector)
    effect(() => {
      if (this.store.error() === null) return
      untracked(() => {
        this.signInForm.password().reset('')
        afterNextRender(() => this.signInForm.password().focusBoundControl(), { injector })
      })
    })
  }

  protected submit(event: SubmitEvent): void {
    event.preventDefault()
    if (this.store.isPending()) return
    const state = this.signInForm()
    state.markAsTouched()
    if (state.invalid()) {
      const firstInvalid = this.signInForm.email().invalid()
        ? this.signInForm.email
        : this.signInForm.password
      firstInvalid().focusBoundControl()
      return
    }
    const { email: typedEmail, password } = this.model()
    this.store.signIn({ email: typedEmail.trim(), password }, this.returnUrl())
  }
}
