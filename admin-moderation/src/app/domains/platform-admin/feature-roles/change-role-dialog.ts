import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  effect,
  model,
  output,
  signal,
  untracked,
} from '@angular/core'
import { FormField, disabled, form } from '@angular/forms/signals'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideTriangleAlert } from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { HlmFieldImports } from '@spartan-ng/helm/field'
import { HlmInput } from '@spartan-ng/helm/input'
import { HlmSelectImports } from '@spartan-ng/helm/select'
import { ConfirmDialog, ReasonField } from '../../../shared/ui'
import { validateEntityId, validateReason } from '../../../shared/util'
import { ChangeRoleStore, RolesStore } from '../data'
import {
  PLATFORM_ROLES,
  PLATFORM_ROLES_COPY,
  PLATFORM_ROLE_LABELS,
  normalizeRoleReason,
  shortUserId,
  type PlatformRole,
} from '../model'
import { RoleErrorAlert } from '../ui'
import { keepFocusInRoleDialog } from './dialog-focus'
import type { ChangeRoleTarget } from './role-dialog-target'
import {
  ChangeRoleForm,
  USER_ID_INPUT_ID,
  ROLE_TRIGGER_ID,
  initialForm,
  targetKey,
} from './change-role-dialog.model'

/**
 * "Assign role…" and "Change role…" (logic map §10.2, m18). Assign asks for the user ID; both pick
 * a role and a reason inside the Alert Dialog, with the §10.2 confirmation sentence and, when the
 * role becomes Platform administrator, the admin warning. Confirming sends
 * `changeLearningPlatformRole` through `ChangeRoleStore` with the row's revision (`null` for an
 * account that has no role in the loaded list).
 */
@Component({
  selector: 'am-change-role-dialog',
  imports: [
    FormField,
    NgIcon,
    HlmAlertImports,
    HlmFieldImports,
    HlmInput,
    HlmSelectImports,
    ConfirmDialog,
    ReasonField,
    RoleErrorAlert,
  ],
  providers: [provideIcons({ lucideTriangleAlert })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './change-role-dialog.html',
})
export class ChangeRoleDialog {
  protected readonly store = inject(ChangeRoleStore)
  private readonly rolesStore = inject(RolesStore)

  readonly open = model(false)
  readonly target = input.required<ChangeRoleTarget | null>()

  /** "Reload" after a revision conflict: the page reads the list again and closes the dialog. */
  readonly reload = output()

  protected readonly copy = PLATFORM_ROLES_COPY
  protected readonly labels = PLATFORM_ROLE_LABELS
  protected readonly roleOptions = PLATFORM_ROLES
  protected readonly userIdInputId = USER_ID_INPUT_ID
  protected readonly roleTriggerId = ROLE_TRIGGER_ID
  protected readonly short = shortUserId
  protected readonly roleLabel = (role: PlatformRole): string => PLATFORM_ROLE_LABELS[role]

  private readonly key = computed(() => targetKey(this.target()))
  protected readonly formModel = signal<ChangeRoleForm>(initialForm(null))
  protected readonly roleForm = form(this.formModel, (path) => {
    validateEntityId(path.userId)
    validateReason(path.reason)
    disabled(path, () => this.store.isPending())
  })

  protected readonly isAssign = computed(() => this.target()?.kind !== 'change')
  protected readonly changingRow = computed(() => {
    const target = this.target()
    return target?.kind === 'change' ? target.row : null
  })
  protected readonly submittedUserId = computed(() => this.formModel().userId.trim())
  /** The role the account has now, as far as the loaded rows know. */
  private readonly currentRole = computed(
    () => this.changingRow()?.role ?? this.rolesStore.find(this.submittedUserId())?.role ?? null
  )
  protected readonly showsAdminWarning = computed(
    () => this.formModel().role === 'PLATFORM_ADMIN' && this.currentRole() !== 'PLATFORM_ADMIN'
  )
  protected readonly isFinal = computed(() => this.store.errorState() === 'admin-required')
  protected readonly userIdError = computed(() => {
    const state = this.roleForm.userId()
    return state.touched() && state.invalid() ? (state.errors()[0]?.message ?? null) : null
  })

  constructor() {
    keepFocusInRoleDialog(this.open, this.store.status)
    // Another row (or a new assign after a success) starts with a fresh, untouched form; reopening
    // the same target after Cancel keeps what was typed, and so the idempotency key.
    effect(() => {
      this.key()
      untracked(() => this.roleForm().reset(initialForm(this.target())))
    })
  }

  protected onOpenChange(open: boolean): void {
    this.open.set(open)
    if (!open) this.store.dismissError()
  }

  protected confirm(): void {
    if (this.roleForm().invalid()) return
    const { role, reason } = this.formModel()
    const targetUserId = this.submittedUserId()
    this.store.change({
      targetUserId,
      role,
      expectedRevision: this.rolesStore.find(targetUserId)?.revision ?? null,
      reason: normalizeRoleReason(reason),
    })
  }
}
