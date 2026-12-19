import { ENTITY_ID_MAX_LENGTH } from '../../../shared/util'
import type { ContentKind, ContentReferenceError } from './content-reference.model'

/** Copy of Find content (design m01–m03, logic map §3). */
export const FIND_CONTENT_COPY = {
  eyebrow: 'Content',
  title: 'Find content',
  description:
    'Open a published test or topic by its link or ID. There is no moderation queue: content is found by link or ID.',
  linkLabel: 'Test or topic link or ID',
  linkPlaceholder: 'Paste a link from Dash Stack or an ID',
  linkHint: `Accepts …/learning/tests/<id>, …/learning/topics/<id>, …/learning/topics/<id>/exercises/<id>, or a bare ID (max ${ENTITY_ID_MAX_LENGTH} characters).`,
  recognised: 'Recognised:',
  exercise: 'exercise',
  willBeHighlighted: 'will be highlighted',
  kindLabel: 'Content type for a bare ID',
  reasonLabel: 'Review reason',
  reasonPlaceholder: 'Why are you opening this content?',
  reasonHint:
    'Required only for private content. Only platform administrators can review private content.',
  submit: 'Open review',
  helpTitle: 'Where to find a link',
  helpSteps: [
    'Open the test or topic in Dash Stack.',
    'Copy the address from the browser bar.',
    'Paste it above. Exercise links open their topic.',
  ],
  recentTitle: 'Recently opened',
  recentNote: 'this browser only',
  /** Not on the artboards (invented, AM3-F1). */
  recentClear: 'Clear',
} as const

export const CONTENT_KIND_LABELS = {
  test: 'Test',
  topic: 'Topic',
} as const satisfies Record<ContentKind, string>

/** Link field errors. Not on the artboards (invented, AM3-F1). */
export const CONTENT_REFERENCE_ERROR_COPY = {
  empty: 'Enter a test or topic link, or an ID.',
  invalidLink: 'This isn’t a Dash Stack test, topic or exercise link.',
  invalidId: `IDs are 1 to ${ENTITY_ID_MAX_LENGTH} characters, without spaces.`,
} as const satisfies Record<ContentReferenceError, string>
