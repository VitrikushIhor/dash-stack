import { cn } from '@/shared/lib/utils'

export const SITE_HEADER_VARIANT = {
  VOCABULARY: 'vocabulary',
  LEARNING: 'learning',
} as const

export type SiteHeaderVariant =
  (typeof SITE_HEADER_VARIANT)[keyof typeof SITE_HEADER_VARIANT]

type SiteHeaderVariantConfig = {
  header: string
  container: string
  brand: string
  hasBrandIcon: boolean
  isUserMenuFirst: boolean
  userMenuFallback: string
  activeItem: string
  inactiveItem: string
}

const SITE_HEADER_VARIANTS: Record<SiteHeaderVariant, SiteHeaderVariantConfig> =
  {
    [SITE_HEADER_VARIANT.VOCABULARY]: {
      header: 'bg-background/95 border-b backdrop-blur',
      container: 'flex h-16 items-center gap-3 p-4 sm:gap-4',
      brand: 'shrink-0 font-semibold tracking-tight',
      hasBrandIcon: false,
      isUserMenuFirst: true,
      userMenuFallback: 'h-11 w-44 rounded-md',
      activeItem: '',
      inactiveItem: '',
    },
    [SITE_HEADER_VARIANT.LEARNING]: {
      header: 'bg-background border-b',
      container:
        'mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-8 md:gap-8',
      brand:
        'text-foreground flex shrink-0 items-center gap-2.5 text-lg font-bold',
      hasBrandIcon: true,
      isUserMenuFirst: false,
      userMenuFallback: 'h-9 w-28 rounded-md',
      activeItem:
        'bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary font-semibold',
      inactiveItem: 'text-muted-foreground font-medium',
    },
  }

export function getSiteHeaderVariant(variant: SiteHeaderVariant) {
  return SITE_HEADER_VARIANTS[variant]
}

export function getNavItemStyles(
  variant: SiteHeaderVariant,
  isActive: boolean,
  className?: string
): { buttonVariant: 'secondary' | 'ghost'; className: string } {
  const config = SITE_HEADER_VARIANTS[variant]
  const isVocabulary = variant === SITE_HEADER_VARIANT.VOCABULARY

  return {
    buttonVariant: isVocabulary && isActive ? 'secondary' : 'ghost',
    className: cn(
      isActive ? config.activeItem : config.inactiveItem,
      className
    ),
  }
}
