import { ROUTES } from '@/shared/config'
import { type User } from '@/entities/user'
import { SiteHeader } from './site-header'
import { SITE_HEADER_VARIANT } from './site-header-variants'

type LearningHeaderProps = {
  user: User | null
}

const LEARNING_BRAND = { label: 'Dash Stack', href: ROUTES.learningTests }

export function LearningHeader({ user }: LearningHeaderProps) {
  return (
    <SiteHeader
      brand={LEARNING_BRAND}
      mobileMenuTitle='Learning'
      navLabel='Main navigation'
      user={user}
      variant={SITE_HEADER_VARIANT.LEARNING}
    />
  )
}
