import type { Metadata } from 'next'
import { type SearchParams } from 'nuqs/server'
import { PartnersPage } from '@/views/partners'

export const metadata: Metadata = { title: 'Partners' }

export const dynamic = 'force-dynamic'

export default function PartnersRoute({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  return <PartnersPage searchParams={searchParams} />
}
