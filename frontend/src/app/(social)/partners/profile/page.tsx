import type { Metadata } from 'next'
import { LanguageProfilePage } from '@/views/partners'

export const metadata: Metadata = { title: 'Your language profile' }

export const dynamic = 'force-dynamic'

export default function LanguageProfileRoute() {
  return <LanguageProfilePage />
}
