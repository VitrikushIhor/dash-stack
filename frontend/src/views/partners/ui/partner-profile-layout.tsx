import { type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronLeftIcon } from 'lucide-react'
import { ROUTES } from '@/shared/config'

type PartnerProfileLayoutProps = {
  children: ReactNode
  /** Heading for screen readers, when there is no profile with its own heading */
  title?: string
}

export function PartnerProfileLayout({
  children,
  title,
}: PartnerProfileLayoutProps) {
  return (
    <main className='mx-auto max-w-200 space-y-6 px-4 py-8 sm:px-8'>
      <Link
        href={ROUTES.partners}
        className='text-primary inline-flex items-center gap-1.5 text-sm font-medium hover:underline'
      >
        <ChevronLeftIcon aria-hidden='true' className='size-5 rtl:rotate-180' />
        All partners
      </Link>
      {title && <h1 className='sr-only'>{title}</h1>}
      {children}
    </main>
  )
}
