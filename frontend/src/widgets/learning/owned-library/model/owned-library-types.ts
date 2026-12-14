import { type LearningTestVisibility } from '@/entities/learning'

export type SetPage = (update: { page: number }) => Promise<unknown>

export type OwnedLibraryItem = {
  readonly title: string
  readonly description: string
  readonly englishLevel: string | null
  readonly visibility: LearningTestVisibility | null
  readonly publishedAt: string | null
  readonly pageOpenCount: number
}

export type OwnedLibraryQuery = {
  readonly isPending: boolean
  readonly isError: boolean
  readonly error: Error | null
  readonly data:
    | {
        readonly totalCount: number
        readonly pageSize: number
        readonly items: readonly unknown[]
      }
    | undefined
  readonly refetch: () => Promise<unknown>
}
