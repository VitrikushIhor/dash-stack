import { Loader2 } from 'lucide-react'
import { EmptyState, WidgetErrorState } from '@/shared/ui/feedback'
import {
  learningErrorMessage,
  type useLearningTestCopySources,
} from '@/entities/learning'
import { CopySourcesPageView } from './copy-sources-page'

export function CopySourcesResults({
  query,
  ...pageProps
}: Omit<Parameters<typeof CopySourcesPageView>[0], 'result'> & {
  readonly query: ReturnType<typeof useLearningTestCopySources>
}) {
  if (query.isPending) {
    return (
      <output className='text-muted-foreground flex items-center gap-2 py-8 text-sm'>
        <Loader2 className='size-4 animate-spin' aria-hidden='true' />
        Searching tests…
      </output>
    )
  }
  if (query.isError) {
    return (
      <WidgetErrorState
        size='compact'
        title='Could not load tests'
        description={learningErrorMessage(
          query.error,
          'Tests could not be loaded. Try again.'
        )}
        onRetry={() => void query.refetch()}
      />
    )
  }
  if (!query.data) {
    return <EmptyState title='No tests match these filters' />
  }
  return <CopySourcesPageView result={query.data} {...pageProps} />
}
