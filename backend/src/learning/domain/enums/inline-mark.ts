export const INLINE_MARK = {
  BOLD: 'bold',
  ITALIC: 'italic',
  UNDERLINE: 'underline',
} as const;

export type InlineMarkType = (typeof INLINE_MARK)[keyof typeof INLINE_MARK];

export const MAX_INLINE_MARKS = Object.keys(INLINE_MARK).length;
