import { type ReactNode } from 'react'
import { PartnersLayout } from './partners-layout'

export function RequestsLayout({ children }: { children: ReactNode }) {
  return (
    <PartnersLayout
      title='Requests'
      description='Accept a request to open a chat. If you decline, the sender is not told.'
      className='max-w-200'
    >
      {children}
    </PartnersLayout>
  )
}
