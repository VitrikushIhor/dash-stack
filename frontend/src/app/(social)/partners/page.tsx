import type { Metadata } from 'next'
import { PartnersPage } from '@/views/partners'

export const metadata: Metadata = { title: 'Partners' }

export default function PartnersRoute() {
  return <PartnersPage />
}
