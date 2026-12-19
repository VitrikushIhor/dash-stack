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
  DEFAULT_ASSIGN_ROLE,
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

type ChangeRoleForm = { userId: string; role: PlatformRole; reason: string }

const USER_ID_INPUT_ID = 'am-role-user-id'
const ROLE_TRIGGER_ID = 'am-role-select'

function initialForm(target: ChangeRoleTarget | null): ChangeRoleForm {
  return target?.kind === 'change'
    ? { userId: target.row.userId, role: target.row.role, reason: '' }
    : { userId: '', role: DEFAULT_ASSIGN_ROLE, reason: '' }
}

function targetKey(target: ChangeRoleTarget | null): string {
  if (target === null) return ''
  return target.kind === 'assign'
    ? `assign:${target.session}`
    : `change:${target.row.userId}:${target.row.role}:${target.row.revision}`
}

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
  template: `
    <am-confirm-dialog
      [open]="open()"
      [title]="isAssign() ? copy.assignTitle : copy.changeTitle"
      [confirmLabel]="isFinal() ? undefined : isAssign() ? copy.confirmAssign : copy.confirmChange"
      [submittingLabel]="isAssign() ? copy.submittingAssign : copy.submittingChange"
      [cancelLabel]="isFinal() ? copy.close : copy.cancel"
      [confirmDisabled]="roleForm().invalid()"
      [submitting]="store.isPending()"
      (openChange)="onOpenChange($event)"
      (confirmed)="confirm()"
    >
      @if (store.errorState(); as state) {
        <am-role-error-alert
          amConfirmDialogAlert
          [state]="state"
          (retry)="store.retry()"
          (reload)="reload.emit()"
        />
      }
      @if (!isFinal()) {
        @if (changingRow(); as row) {
          <p class="text-sm">
            {{ copy.change }}
            <code class="font-mono text-xs">{{ short(row.userId) }}</code>
            {{ copy.from }} <strong>{{ labels[row.role] }}</strong> {{ copy.to }}
            <strong>{{ labels[formModel().role] }}</strong
            >?
          </p>
        } @else {
          <hlm-field class="gap-1.5 data-[matches-spartan-invalid=true]:text-foreground">
            <label hlmFieldLabel [for]="userIdInputId">{{ copy.userIdLabel }}</label>
            <input
              hlmInput
              type="text"
              autocomplete="off"
              spellcheck="false"
              class="font-mono"
              [id]="userIdInputId"
              [formField]="roleForm.userId"
            />
            @if (userIdError(); as error) {
              <hlm-field-error class="text-[0.8125rem]" [forceShow]="true">{{
                error
              }}</hlm-field-error>
            } @else {
              <p hlmFieldDescription class="text-[0.8125rem] leading-[1.125rem]">
                {{ copy.userIdHint }}
              </p>
            }
          </hlm-field>
        }

        <hlm-field class="gap-1.5">
          <label hlmFieldLabel [for]="roleTriggerId">{{ copy.roleLabel }}</label>
          <hlm-select [formField]="roleForm.role" [itemToString]="roleLabel">
            <hlm-select-trigger class="w-full" [buttonId]="roleTriggerId">
              <hlm-select-value />
            </hlm-select-trigger>
            <hlm-select-content *hlmSelectPortal>
              @for (role of roleOptions; track role) {
                <hlm-select-item [value]="role">{{ labels[role] }}</hlm-select-item>
              }
            </hlm-select-content>
          </hlm-select>
        </hlm-field>

        @if (showsAdminWarning()) {
          <div hlmAlert class="bg-warning/20 border-warning/30">
            <ng-icon
              class="text-warning-foreground"
              name="lucideTriangleAlert"
              aria-hidden="true"
            />
            <p hlmAlertTitle class="text-warning-foreground font-semibold">
              {{ copy.adminWarning }}
            </p>
          </div>
        }

        <am-reason-field [field]="roleForm.reason" [hint]="copy.reasonHint" />

        @if (isAssign() && submittedUserId()) {
          <p class="text-sm">
            {{ copy.give }} <strong>{{ labels[formModel().role] }}</strong> {{ copy.to }}
            <code class="font-mono text-xs">{{ short(submittedUserId()) }}</code
            >?
          </p>
        }
      }
    </am-confirm-dialog>
  `,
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
