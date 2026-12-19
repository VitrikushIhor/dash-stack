import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { RouterLink } from '@angular/router'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCopy, lucideUser } from '@ng-icons/lucide'
import { HlmBadge } from '@spartan-ng/helm/badge'
import { HlmButton } from '@spartan-ng/helm/button'
import { copyWithToast } from '../../../shared/ui'
import {
  AUDIT_LOG_COPY,
  RESOLVE_CASE_ID_PARAM,
  RESOLVE_CASE_PATH,
  type AuditActor,
  type AuditDate,
  type AuditReason,
  type AuditTarget,
  type AuditWhen,
} from '../model'

const SHORT_ID_LENGTH = 8

function shortId(id: string): string {
  return id.length > SHORT_ID_LENGTH ? `${id.slice(0, SHORT_ID_LENGTH)}…` : id
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1)
}

/** Wrapped text in a cell of the virtual table, whose cells truncate to one line by default. */
const WRAP = 'block whitespace-normal break-words line-clamp-2'

/** "When" (m19): local time plus relative time; the full date and time in the title. */
@Component({
  selector: 'am-audit-when-cell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block whitespace-normal' },
  template: `
    <time [class]="wrap" [attr.datetime]="when().iso" [attr.title]="when().title">
      {{ when().text }}
    </time>
  `,
})
export class AuditWhenCell {
  readonly when = input.required<AuditWhen>()
  protected readonly wrap = WRAP
}

/** Plain wrapped text: Action label and "Kept until". */
@Component({
  selector: 'am-audit-text-cell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block whitespace-normal' },
  template: `<span [class]="wrap" [attr.title]="text()">{{ text() }}</span>`,
})
export class AuditTextCell {
  readonly text = input.required<string>()
  protected readonly wrap = WRAP
}

/** "Kept until" (`expiresAt`) as a local date. */
@Component({
  selector: 'am-audit-date-cell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block whitespace-normal' },
  template: `<time [class]="wrap" [attr.datetime]="date().iso">{{ date().text }}</time>`,
})
export class AuditDateCell {
  readonly date = input.required<AuditDate>()
  protected readonly wrap = WRAP
}

/** Actor (m19): "User d4c8a1f0…" with the full ID in the title, or "System (bootstrap)" in grey. */
@Component({
  selector: 'am-audit-actor-cell',
  imports: [NgIcon],
  providers: [provideIcons({ lucideUser })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-w-0 items-center gap-1.5 whitespace-normal' },
  template: `
    @switch (actor().kind) {
      @case ('user') {
        <ng-icon name="lucideUser" class="text-muted-foreground shrink-0" aria-hidden="true" />
        <span class="min-w-0 truncate"
          >{{ copy.user }}
          <code class="font-mono text-xs" [attr.title]="userId()">{{ shortUserId() }}</code></span
        >
      }
      @case ('system') {
        <span class="text-muted-foreground line-clamp-2">{{ label() }}</span>
      }
      @default {
        <code class="min-w-0 truncate font-mono text-xs" [attr.title]="label()">{{ label() }}</code>
      }
    }
  `,
})
export class AuditActorCell {
  readonly actor = input.required<AuditActor>()

  protected readonly copy = AUDIT_LOG_COPY
  protected readonly userId = computed(() => {
    const actor = this.actor()
    return actor.kind === 'user' ? actor.userId : ''
  })
  protected readonly shortUserId = computed(() => shortId(this.userId()))
  protected readonly label = computed(() => {
    const actor = this.actor()
    if (actor.kind === 'system') return actor.label
    return actor.kind === 'other' ? actor.key : actor.userId
  })
}

/** Target (m19): kind badge, the short ID (a review link for TEST / TOPIC) and a copy button. */
@Component({
  selector: 'am-audit-target-cell',
  imports: [NgIcon, RouterLink, HlmBadge, HlmButton],
  providers: [provideIcons({ lucideCopy })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-w-0 items-center gap-1.5' },
  template: `
    <span hlmBadge variant="secondary" class="shrink-0 rounded-md font-semibold">
      {{ target().kind }}
    </span>
    @if (target().link; as link) {
      <a
        class="text-primary min-w-0 truncate font-mono text-xs font-medium underline underline-offset-2"
        [routerLink]="link"
        [attr.title]="target().id"
        >{{ shortId() }}</a
      >
    } @else {
      <code
        class="text-foreground min-w-0 truncate font-mono text-xs font-medium"
        [attr.title]="target().id"
        >{{ shortId() }}</code
      >
    }
    <button
      hlmBtn
      type="button"
      variant="ghost"
      size="icon-sm"
      class="text-muted-foreground size-7 shrink-0"
      [attr.aria-label]="copyLabel()"
      (click)="copy()"
    >
      <ng-icon name="lucideCopy" class="text-[0.875rem]" aria-hidden="true" />
    </button>
  `,
})
export class AuditTargetCell {
  readonly target = input.required<AuditTarget>()

  protected readonly shortId = computed(() => shortId(this.target().id))
  protected readonly copyLabel = computed(() => `Copy ${lowerFirst(this.target().idLabel)}`)

  protected copy(): Promise<boolean> {
    const target = this.target()
    return copyWithToast(target.id, `${target.idLabel} copied.`)
  }
}

/**
 * Reason (m19): system reasons in grey; "Resolve case…" under it when the row carries a case ID,
 * opening `/cases/resolve?caseId=<id>`.
 */
@Component({
  selector: 'am-audit-reason-cell',
  imports: [RouterLink, HlmButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-w-0 flex-col items-start gap-1 whitespace-normal' },
  template: `
    <span
      class="max-w-full break-words"
      [class.line-clamp-1]="caseId() !== null"
      [class.line-clamp-2]="caseId() === null"
      [class.text-muted-foreground]="reason().isSystem"
      [attr.title]="reason().text"
      >{{ reason().text }}</span
    >
    @if (caseId(); as id) {
      <a
        hlmBtn
        variant="outline"
        size="sm"
        [routerLink]="resolvePath"
        [queryParams]="resolveQuery()"
        [attr.aria-label]="copy.resolveCaseFor(id)"
        >{{ copy.resolveCase }}</a
      >
    }
  `,
})
export class AuditReasonCell {
  readonly reason = input.required<AuditReason>()
  readonly caseId = input<string | null>(null)

  protected readonly copy = AUDIT_LOG_COPY
  protected readonly resolvePath = RESOLVE_CASE_PATH
  protected readonly resolveQuery = computed(() => ({ [RESOLVE_CASE_ID_PARAM]: this.caseId() }))
}
