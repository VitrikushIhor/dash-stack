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
import {
  EMPTY_SIGN_IN_MODEL,
  FORGOT_PASSWORD_PATH,
  SIGN_IN_COPY,
  signInErrorCopy,
  type SignInModel,
} from '../model'
import { SignInStore } from './sign-in-store'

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
  templateUrl: './sign-in.html',
})
export class SignIn {
  protected readonly store = inject(SignInStore)
  protected readonly copy = SIGN_IN_COPY
  protected readonly forgotPasswordUrl = `${inject(MAIN_APP_URL)}${FORGOT_PASSWORD_PATH}`

  /** `?returnUrl=` (router input binding); only a safe internal path is followed (§9.1). */
  readonly returnUrl = input<string>()

  private readonly model = signal<SignInModel>(EMPTY_SIGN_IN_MODEL)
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
