import { NgTemplateOutlet } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  type TemplateRef,
} from '@angular/core'
import {
  TOPIC_REVIEW_COPY,
  toMaterialBlocks,
  type MaterialDocument,
  type MaterialFigure,
} from '../model'

/** Context of the figure template: `let-figure` is the figure block (asset ID and caption). */
export type MaterialFigureContext = { $implicit: MaterialFigure }

/**
 * Topic materials, read only (logic map §5, m07): headings, paragraphs with bold / italic /
 * underline / links and line breaks, bullet and ordered lists (nested), quotes and figures.
 *
 * - Every text reaches the DOM through interpolation; there is no `innerHTML`.
 * - Links open in a new tab with `rel="noopener noreferrer"`, as in the main app. Only absolute
 *   http(s) URLs become links (`safeLinkHref`); any other target is shown as plain text.
 * - Figures are rendered by the feature through `figureTemplate`, because loading an image is a
 *   data concern (`reviewMedia`) that a `ui/` component must not own.
 */
@Component({
  selector: 'am-topic-materials',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <article
      class="bg-card text-card-foreground flex flex-col gap-4 rounded-[0.875rem] border px-6 py-5 text-[0.9375rem] leading-6"
      [attr.aria-label]="copy.materials"
    >
      @for (block of blocks(); track block.key) {
        @switch (block.kind) {
          @case ('heading') {
            @switch (block.level) {
              @case (1) {
                <h2 class="text-xl leading-7 font-bold">
                  <ng-container
                    [ngTemplateOutlet]="inlinesTemplate"
                    [ngTemplateOutletContext]="{ $implicit: block.inlines }"
                  />
                </h2>
              }
              @case (2) {
                <h3 class="text-[1.0625rem] font-semibold">
                  <ng-container
                    [ngTemplateOutlet]="inlinesTemplate"
                    [ngTemplateOutletContext]="{ $implicit: block.inlines }"
                  />
                </h3>
              }
              @default {
                <h4 class="text-[0.9375rem] font-semibold">
                  <ng-container
                    [ngTemplateOutlet]="inlinesTemplate"
                    [ngTemplateOutletContext]="{ $implicit: block.inlines }"
                  />
                </h4>
              }
            }
          }
          @case ('paragraph') {
            <p>
              <ng-container
                [ngTemplateOutlet]="inlinesTemplate"
                [ngTemplateOutletContext]="{ $implicit: block.inlines }"
              />
            </p>
          }
          @case ('list') {
            <ng-container
              [ngTemplateOutlet]="listTemplate"
              [ngTemplateOutletContext]="{ $implicit: block }"
            />
          }
          @case ('quote') {
            <blockquote class="bg-muted flex flex-col gap-2 rounded-lg px-4 py-3">
              @for (paragraph of block.paragraphs; track paragraph.key) {
                <p>
                  <ng-container
                    [ngTemplateOutlet]="inlinesTemplate"
                    [ngTemplateOutletContext]="{ $implicit: paragraph.inlines }"
                  />
                </p>
              }
            </blockquote>
          }
          @case ('figure') {
            <ng-container
              [ngTemplateOutlet]="figureTemplate()"
              [ngTemplateOutletContext]="{ $implicit: block }"
            />
          }
        }
      } @empty {
        <p class="text-muted-foreground py-6 text-center">{{ copy.noMaterials }}</p>
      }
    </article>

    <ng-template #listTemplate let-list>
      @if (list.ordered) {
        <ol class="flex list-decimal flex-col gap-1 ps-6">
          <ng-container
            [ngTemplateOutlet]="itemsTemplate"
            [ngTemplateOutletContext]="{ $implicit: list.items }"
          />
        </ol>
      } @else {
        <ul
          class="flex flex-col gap-1 ps-6"
          [class]="list.depth === 0 ? 'list-disc' : 'list-[circle]'"
        >
          <ng-container
            [ngTemplateOutlet]="itemsTemplate"
            [ngTemplateOutletContext]="{ $implicit: list.items }"
          />
        </ul>
      }
    </ng-template>

    <ng-template #itemsTemplate let-items>
      @for (item of items; track item.key) {
        <li>
          @for (child of item.children; track child.key) {
            @if (child.kind === 'paragraph') {
              <span class="block">
                <ng-container
                  [ngTemplateOutlet]="inlinesTemplate"
                  [ngTemplateOutletContext]="{ $implicit: child.inlines }"
                />
              </span>
            } @else {
              <ng-container
                [ngTemplateOutlet]="listTemplate"
                [ngTemplateOutletContext]="{ $implicit: child }"
              />
            }
          }
        </li>
      }
    </ng-template>

    <ng-template #inlinesTemplate let-inlines>
      @for (inline of inlines; track inline.key) {
        @if (inline.kind === 'break') {
          <br />
        } @else if (inline.href) {
          <a
            class="text-primary underline underline-offset-2"
            target="_blank"
            rel="noopener noreferrer"
            [href]="inline.href"
            ><ng-container
              [ngTemplateOutlet]="markedTemplate"
              [ngTemplateOutletContext]="{ $implicit: inline.text, marks: inline.marks, index: 0 }"
          /></a>
        } @else {
          <ng-container
            [ngTemplateOutlet]="markedTemplate"
            [ngTemplateOutletContext]="{ $implicit: inline.text, marks: inline.marks, index: 0 }"
          />
        }
      }
    </ng-template>

    <ng-template #markedTemplate let-text let-marks="marks" let-index="index">
      @switch (marks[index]) {
        @case ('bold') {
          <strong
            ><ng-container
              [ngTemplateOutlet]="markedTemplate"
              [ngTemplateOutletContext]="{ $implicit: text, marks: marks, index: index + 1 }"
          /></strong>
        }
        @case ('italic') {
          <em
            ><ng-container
              [ngTemplateOutlet]="markedTemplate"
              [ngTemplateOutletContext]="{ $implicit: text, marks: marks, index: index + 1 }"
          /></em>
        }
        @case ('underline') {
          <u
            ><ng-container
              [ngTemplateOutlet]="markedTemplate"
              [ngTemplateOutletContext]="{ $implicit: text, marks: marks, index: index + 1 }"
          /></u>
        }
        @default {
          <ng-container>{{ text }}</ng-container>
        }
      }
    </ng-template>
  `,
})
export class TopicMaterials {
  readonly document = input.required<MaterialDocument>()
  /** Renders one figure; the feature binds it to the moderation media request. */
  readonly figureTemplate = input.required<TemplateRef<MaterialFigureContext>>()

  protected readonly copy = TOPIC_REVIEW_COPY
  protected readonly blocks = computed(() => toMaterialBlocks(this.document()))
}
