import { useQuery } from '@tanstack/react-query'
import { learningQueryKeys } from '../learning-query-keys'
import { learningOwnedTopicLibraryApi } from '../owned-topic-library-api'

export function useLearningOwnedTopics(actorId: string, page: number) {
  return useQuery({
    queryKey: learningQueryKeys.ownedTopics(actorId, page),
    queryFn: () => learningOwnedTopicLibraryApi.search({ page }),
  })
}
