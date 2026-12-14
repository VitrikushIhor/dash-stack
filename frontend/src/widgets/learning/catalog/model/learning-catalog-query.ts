import { type LearningCatalogFilters } from '@/entities/learning'
import { type LearningCatalogResource } from './catalog-resource'

export type LearningCatalogItem = {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly englishLevel: string | null
  readonly pageOpenCount: number
}

export type LearningCatalogQuery = {
  readonly isPending: boolean
  readonly isError: boolean
  readonly error: Error | null
  readonly refetch: () => unknown
  readonly data:
    | {
        readonly items: readonly LearningCatalogItem[]
        readonly totalCount: number
        readonly pageSize: number
      }
    | undefined
}

type SetFilters = (update: Partial<LearningCatalogFilters>) => Promise<unknown>

export type CatalogProps = {
  readonly resource: LearningCatalogResource
  readonly setFilters: SetFilters
}

type ResourceCatalogQuery<Item> = Omit<LearningCatalogQuery, 'data'> & {
  readonly data:
    | {
        readonly items: readonly Item[]
        readonly totalCount: number
        readonly pageSize: number
      }
    | undefined
}

export function toLearningCatalogQuery<
  Item extends Omit<LearningCatalogItem, 'id'>,
>(
  query: ResourceCatalogQuery<Item>,
  idOf: (item: Item) => string
): LearningCatalogQuery {
  const { data } = query
  return {
    isPending: query.isPending,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    data: data && {
      totalCount: data.totalCount,
      pageSize: data.pageSize,
      items: data.items.map((item) => ({
        id: idOf(item),
        title: item.title,
        description: item.description,
        englishLevel: item.englishLevel,
        pageOpenCount: item.pageOpenCount,
      })),
    },
  }
}
