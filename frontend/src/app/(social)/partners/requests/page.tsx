import type { Metadata } from 'next'
import { RequestsPage } from '@/views/partners'

export const metadata: Metadata = { title: 'Requests' }

export default function RequestsRoute() {
  return <RequestsPage />
}
