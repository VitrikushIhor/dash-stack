import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core'
import { FormField, form, validate } from '@angular/forms/signals'
import { Router } from '@angular/router'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCircleAlert, lucideEye } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmCardImports } from '@spartan-ng/helm/card'
import { HlmFieldImports } from '@spartan-ng/helm/field'
import { HlmInput } from '@spartan-ng/helm/input'
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group'
import { PageHeader, ReasonField } from '../../../shared/ui'
import { validateOptionalReason } from '../../../shared/util'
import { RecentlyOpenedStore } from '../data'
import {
  CONTENT_KIND_LABELS,
  CONTENT_KINDS,
  CONTENT_REFERENCE_ERROR_COPY,
  FIND_CONTENT_COPY,
  parseContentReference,
  reviewNavigation,
  reviewNavigationState,
  type ContentKind,
  type ContentReference,
  type RecentlyOpenedItem,
} from '../model'
import { RecentlyOpenedList, RecognisedReference } from '../ui'

type FindContentModel = { reference: string; kind: string; reason: string }

const DEFAULT_KIND: ContentKind = 'test'

function toContentKind(value: string): ContentKind {
  return CONTENT_KINDS.find((kind) => kind === value) ?? DEFAULT_KIND
}

/**
 * Find content (`/`, logic map §3, m01–m03). The API has no search or queue, so content is opened
 * by a pasted link or a bare ID. "Open review" goes to `/tests/:id` or `/topics/:id` (an exercise
 * link adds `?exercise=`); the optional reason travels in navigation state, never in the URL.
 * "Recently opened" is written by the review pages once the content has loaded, so an ID that does
 * not exist never lands in the list.
 */
@Component({
  selector: 'am-find-content',
  imports: [
    FormField,
    NgIcon,
    HlmButton,
    HlmCardImports,
    HlmFieldImports,
    HlmInput,
    HlmToggleGroupImports,
    PageHeader,
    ReasonField,
    RecentlyOpenedList,
    RecognisedReference,
  ],
  providers: [RecentlyOpenedStore, provideIcons({ lucideCircleAlert, lucideEye })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex max-w-[63rem] flex-col gap-5' },
  template: `
    <am-page-header
      [eyebrow]="copy.eyebrow"
      [title]="copy.title"
      [description]="copy.description"
    />

    <section hlmCard>
      <div hlmCardContent>
        <form novalidate class="flex flex-col gap-5" (submit)="submit($event)">
          <div class="flex flex-col gap-3">
            <hlm-field class="gap-1.5 data-[matches-spartan-invalid=true]:text-foreground">
              <label hlmFieldLabel for="am-find-content-reference">{{ copy.linkLabel }}</label>
              <input
                hlmInput
                id="am-find-content-reference"
                type="text"
                autocomplete="off"
                spellcheck="false"
                [placeholder]="copy.linkPlaceholder"
                [formField]="findForm.reference"
              />
              @if (!showReferenceError()) {
                <p hlmFieldDescription class="text-[0.8125rem] leading-[1.125rem]">
                  {{ copy.linkHint }}
                </p>
              }
              <hlm-field-error
                class="flex items-center gap-1.5 text-[0.8125rem]"
                [forceShow]="showReferenceError()"
              >
                <ng-icon name="lucideCircleAlert" class="shrink-0 text-sm" aria-hidden="true" />
                {{ referenceError() }}
              </hlm-field-error>
            </hlm-field>
            <div aria-live="polite">
              @if (recognised(); as reference) {
                <am-recognised-reference [reference]="reference" />
              }
            </div>
          </div>

          <div class="grid gap-5 md:grid-cols-[13.75rem_minmax(0,1fr)]">
            <div class="flex flex-col items-start gap-1.5">
              <span hlmFieldLabel id="am-find-content-kind">{{ copy.kindLabel }}</span>
              <hlm-toggle-group
                type="single"
                role="group"
                class="bg-muted rounded-lg p-0.5"
                aria-labelledby="am-find-content-kind"
                [nullable]="false"
                [formField]="findForm.kind"
              >
                @for (kind of kinds; track kind) {
                  <button
                    hlmToggleGroupItem
                    class="data-[state=on]:bg-background h-8 rounded-md px-3 data-[state=on]:shadow-sm"
                    [value]="kind"
                  >
                    {{ kindLabels[kind] }}
                  </button>
                }
              </hlm-toggle-group>
            </div>

            <am-reason-field
              [field]="findForm.reason"
              [label]="copy.reasonLabel"
              [optional]="true"
              [placeholder]="copy.reasonPlaceholder"
              [hint]="copy.reasonHint"
            />
          </div>

          <button hlmBtn type="submit" class="self-start">
            <ng-icon name="lucideEye" aria-hidden="true" />
            {{ copy.submit }}
          </button>
        </form>
      </div>
    </section>

    @if (isEmpty()) {
      <section hlmCard aria-labelledby="am-find-content-help">
        <div hlmCardContent class="flex flex-col gap-4">
          <div class="flex flex-col gap-2">
            <h2 id="am-find-content-help" class="text-base font-semibold">{{ copy.helpTitle }}</h2>
            <ol class="text-muted-foreground list-inside list-decimal text-sm leading-relaxed">
              @for (step of copy.helpSteps; track step) {
                <li>{{ step }}</li>
              }
            </ol>
          </div>
          @if (recent.items().length > 0) {
            <am-recently-opened-list
              [items]="recent.items()"
              [now]="openedAt"
              (opened)="reopen($event)"
              (cleared)="recent.clear()"
            />
          }
        </div>
      </section>
    }
  `,
})
export class FindContent {
  private readonly router = inject(Router)
  protected readonly recent = inject(RecentlyOpenedStore)

  protected readonly copy = FIND_CONTENT_COPY
  protected readonly kinds = CONTENT_KINDS
  protected readonly kindLabels = CONTENT_KIND_LABELS
  protected readonly openedAt = new Date()

  private readonly model = signal<FindContentModel>({
    reference: '',
    kind: DEFAULT_KIND,
    reason: '',
  })

  private readonly parsed = computed(() => {
    const { reference, kind } = this.model()
    return parseContentReference(reference, toContentKind(kind))
  })

  protected readonly findForm = form(this.model, (path) => {
    validate(path.reference, () => {
      const result = this.parsed()
      return result.ok
        ? undefined
        : { kind: 'contentReference', message: CONTENT_REFERENCE_ERROR_COPY[result.error] }
    })
    validateOptionalReason(path.reason)
  })

  protected readonly recognised = computed(() => {
    const result = this.parsed()
    return result.ok ? result.reference : null
  })
  protected readonly isEmpty = computed(() => this.model().reference.trim().length === 0)
  protected readonly showReferenceError = computed(() => {
    const state = this.findForm.reference()
    return state.touched() && state.invalid()
  })
  protected readonly referenceError = computed(
    () => this.findForm.reference().errors()[0]?.message ?? ''
  )

  constructor() {
    // A recognised link decides the type, so the bare-ID toggle shows it (m02).
    effect(() => {
      const reference = this.recognised()
      if (reference === null || !this.model().reference.includes('/')) return
      untracked(() => this.findForm.kind().value.set(reference.kind))
    })
  }

  protected submit(event: SubmitEvent): void {
    event.preventDefault()
    const state = this.findForm()
    state.markAsTouched()
    const reference = this.recognised()
    if (reference === null) {
      this.findForm.reference().focusBoundControl()
      return
    }
    if (this.findForm.reason().invalid()) {
      this.findForm.reason().focusBoundControl()
      return
    }
    this.open(reference, this.model().reason)
  }

  protected reopen(item: RecentlyOpenedItem): void {
    this.recent.add({ ...this.referenceOf(item), openedAt: new Date().toISOString() })
  }

  private open(reference: ContentReference, reason: string): void {
    const { commands, queryParams } = reviewNavigation(reference)
    void this.router.navigate(commands, { queryParams, state: reviewNavigationState(reason) })
  }

  private referenceOf({ kind, id, exerciseId }: RecentlyOpenedItem): ContentReference {
    return exerciseId === undefined ? { kind, id } : { kind, id, exerciseId }
  }
}
