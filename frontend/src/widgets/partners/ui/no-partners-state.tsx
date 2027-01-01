import { SearchIcon } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import { EmptyState } from '@/shared/ui/feedback'
import { NO_MATCHES_TITLE } from '../model/search-status'

type NoPartnersStateProps = {
  /** Missing when everyone is already shown, so there is nothing left to widen */
  onShowAll?: () => void
}

export function NoPartnersState({ onShowAll }: NoPartnersStateProps) {
  return (
    <EmptyState
      icon={SearchIcon}
      title={NO_MATCHES_TITLE}
      description={
        onShowAll
          ? 'Show everyone who speaks or learns this language, at any level.'
          : 'No one speaks or learns this language yet. Choose another language.'
      }
      className='bg-card'
      action={
        onShowAll && (
          <Button variant='outline' onClick={onShowAll}>
            Show all
          </Button>
        )
      }
    />
  )
}
