import type { Metadata } from 'next'
import { PartnersPage } from '@/views/partners'

export const metadata: Metadata = { title: 'Partners' }

export const dynamic = 'force-dynamic'

export default function PartnersRoute() {
  return <PartnersPage />
}
