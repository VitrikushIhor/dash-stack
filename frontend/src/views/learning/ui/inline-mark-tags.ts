import type { LearningInlineMark } from '../model/learning-content'
import { INLINE_MARK } from '../model/learning-question-constants'

export type InlineMarkType = LearningInlineMark['type']

export const INLINE_MARK_ORDER: readonly InlineMarkType[] =
  Object.values(INLINE_MARK)

export const INLINE_MARK_TAG = {
  [INLINE_MARK.BOLD]: 'strong',
  [INLINE_MARK.ITALIC]: 'em',
  [INLINE_MARK.UNDERLINE]: 'u',
} as const satisfies Record<InlineMarkType, keyof HTMLElementTagNameMap>

export const INLINE_MARK_LABEL = {
  [INLINE_MARK.BOLD]: 'Bold',
  [INLINE_MARK.ITALIC]: 'Italic',
  [INLINE_MARK.UNDERLINE]: 'Underline',
} as const satisfies Record<InlineMarkType, string>

const INLINE_MARK_BY_TAG_NAME: ReadonlyMap<string, InlineMarkType> = new Map([
  ['B', INLINE_MARK.BOLD],
  ['STRONG', INLINE_MARK.BOLD],
  ['I', INLINE_MARK.ITALIC],
  ['EM', INLINE_MARK.ITALIC],
  ['U', INLINE_MARK.UNDERLINE],
])

export function inlineMarkForTagName(
  tagName: string
): InlineMarkType | undefined {
  return INLINE_MARK_BY_TAG_NAME.get(tagName)
}
