import { type Palette } from '@/shared/lib/providers'
import { cn } from '@/shared/lib/utils'

type PaletteOption = {
  value: Palette
  label: string
  /** Static preview colors: primary, then two accents. */
  swatches: readonly [string, string, string]
}

export const PALETTE_OPTIONS: readonly PaletteOption[] = [
  { value: 'blue', label: 'Blue', swatches: ['#4880FF', '#00B69B', '#FFD56D'] },
  {
    value: 'indigo',
    label: 'Indigo',
    swatches: ['#5B4CFF', '#16D39A', '#FFB020'],
  },
  { value: 'teal', label: 'Teal', swatches: ['#0B7F76', '#FF6B4A', '#FFC857'] },
] as const

/** Decorative preview of a palette: one wide primary bar and two accent dots. */
export function PaletteSwatch({
  swatches,
  className,
}: {
  swatches: PaletteOption['swatches']
  className?: string
}) {
  const [primary, accent, highlight] = swatches

  return (
    <span
      aria-hidden='true'
      className={cn('flex h-10 items-center gap-1.5 p-2', className)}
    >
      <span
        className='h-full flex-1 rounded-md'
        style={{ backgroundColor: primary }}
      />
      <span
        className='size-5 rounded-full'
        style={{ backgroundColor: accent }}
      />
      <span
        className='size-5 rounded-full'
        style={{ backgroundColor: highlight }}
      />
    </span>
  )
}
