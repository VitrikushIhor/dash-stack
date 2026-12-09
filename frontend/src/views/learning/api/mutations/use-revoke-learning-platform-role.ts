'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { RevokeLearningPlatformRoleMutationVariables } from '../generated/graphql'
import { learningQueryKeys } from '../learning-query-keys'
import { platformRoleManagementApi } from '../platform-role-management-api'

export function useRevokeLearningPlatformRole(actorId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (variables: RevokeLearningPlatformRoleMutationVariables) =>
      platformRoleManagementApi.revoke(variables),
    retry: false,
    gcTime: 0,
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: learningQueryKeys.platformRoleAssignments(actorId),
      }),
  })
}
