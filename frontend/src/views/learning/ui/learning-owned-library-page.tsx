'use client'

import type { ComponentProps } from 'react'
import Link from 'next/link'
import { CircleCheck, Plus } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import {
  LEARNING_PILL_TONE,
  LEARNING_STATE_CARD_VARIANT,
  LearningStateCard,
  clampOwnedLibraryPage,
} from '@/entities/learning'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { useLearningOwnedLibrarySearchParams } from '@/features/learning/catalog-filters'
import {
  OwnedLibraryAccessState,
  OwnedLibraryCard,
  OwnedLibraryResults,
} from '@/widgets/learning/owned-library'
import { LearningListPage } from '@/widgets/learning/page-shell'

type OwnedLibraryCardItem = ComponentProps<typeof OwnedLibraryCard>['item']
type OwnedLibraryQuery = ComponentProps<typeof OwnedLibraryResults>['library']

type OwnedLibraryQueryOf<TItem> = Omit<OwnedLibraryQuery, 'data'> & {
  readonly data:
    | {
        readonly totalCount: number
        readonly pageSize: number
        readonly items: readonly TItem[]
      }
    | undefined
}

export type LearningOwnedLibraryResource<TItem extends OwnedLibraryCardItem> = {
  readonly noun: string
  readonly title: string
  readonly description: string
  readonly signInDescription: string
  readonly emptyTitle: string
  readonly emptyDescription: string
  readonly untitledLabel: string
  readonly editLabel: string
  readonly create: { readonly href: string; readonly label: string }
  readonly browse: { readonly href: string; readonly label: string }
  readonly itemId: (item: TItem) => string
  readonly editHref: (id: string) => string
  readonly useLibrary: (
    actorId: string,
    page: number
  ) => OwnedLibraryQueryOf<TItem>
}

function LearningOwnedLibrarySession<TItem extends OwnedLibraryCardItem>({
  resource,
  actorId,
}: {
  readonly resource: LearningOwnedLibraryResource<TItem>
  readonly actorId: string
}) {
  const [filters, setFilters] = useLearningOwnedLibrarySearchParams()
  const currentPage = clampOwnedLibraryPage(filters.page)
  const library = resource.useLibrary(actorId, currentPage)

  return (
    <LearningListPage
      title={resource.title}
      description={resource.description}
      actions={
        <>
          <Button asChild variant='outline'>
            <Link href={resource.browse.href}>{resource.browse.label}</Link>
          </Button>
          <Button asChild>
            <Link href={resource.create.href}>
              <Plus aria-hidden='true' />
              {resource.create.label}
            </Link>
          </Button>
        </>
      }
    >
      <OwnedLibraryResults
        noun={resource.noun}
        library={library}
        currentPage={currentPage}
        setPage={setFilters}
        emptyState={
          <LearningStateCard
            icon={CircleCheck}
            tone={LEARNING_PILL_TONE.SUCCESS}
            variant={LEARNING_STATE_CARD_VARIANT.DASHED}
            title={resource.emptyTitle}
            description={resource.emptyDescription}
            actions={
              <Button asChild>
                <Link href={resource.create.href}>{resource.create.label}</Link>
              </Button>
            }
          />
        }
      >
        <ul className='grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4'>
          {library.data?.items.map((item) => {
            const id = resource.itemId(item)
            return (
              <li key={id}>
                <OwnedLibraryCard
                  item={item}
                  untitledLabel={resource.untitledLabel}
                  editHref={resource.editHref(id)}
                  editLabel={resource.editLabel}
                />
              </li>
            )
          })}
        </ul>
      </OwnedLibraryResults>
    </LearningListPage>
  )
}

export function LearningOwnedLibraryPage<TItem extends OwnedLibraryCardItem>({
  resource,
}: {
  readonly resource: LearningOwnedLibraryResource<TItem>
}) {
  const session = useCurrentUserState()
  const { authState } = session
  if (authState.status !== AUTH_STATE_STATUS.AUTHENTICATED) {
    return (
      <OwnedLibraryAccessState
        noun={resource.noun}
        authState={authState}
        onRetry={() => void session.refetch()}
        title={resource.title}
        signInDescription={resource.signInDescription}
      />
    )
  }
  return (
    <LearningOwnedLibrarySession
      key={authState.user.id}
      resource={resource}
      actorId={authState.user.id}
    />
  )
}
