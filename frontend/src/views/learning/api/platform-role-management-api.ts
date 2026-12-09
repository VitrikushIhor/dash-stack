import { z } from 'zod'
import {
  ChangeLearningPlatformRoleDocument,
  type ChangeLearningPlatformRoleMutationVariables,
  LearningPlatformRoleAssignmentsDocument,
  type LearningPlatformRoleAssignmentsQueryVariables,
  RevokeLearningPlatformRoleDocument,
  type RevokeLearningPlatformRoleMutationVariables,
} from './generated/graphql'
import { executeLearningOperation } from './graphql-client'

const roleSchema = z.enum(['MODERATOR', 'SENIOR_MODERATOR', 'PLATFORM_ADMIN'])
const assignmentsPageSchema = z
  .object({
    assignments: z.array(
      z.object({
        userId: z.string().min(1),
        role: roleSchema,
        revision: z.number().int().nonnegative(),
      })
    ),
    endCursor: z.string().min(1).nullable(),
    hasNextPage: z.boolean(),
  })
  .superRefine((page, context) => {
    if (page.hasNextPage && !page.endCursor) {
      context.addIssue({
        code: 'custom',
        path: ['endCursor'],
        message: 'A next page requires a cursor.',
      })
    }
  })

export const platformRoleManagementApi = {
  list: async (variables: LearningPlatformRoleAssignmentsQueryVariables) => {
    const result = await executeLearningOperation(
      LearningPlatformRoleAssignmentsDocument,
      variables,
      z.object({ learningPlatformRoleAssignments: assignmentsPageSchema })
    )
    return result.learningPlatformRoleAssignments
  },
  change: async (variables: ChangeLearningPlatformRoleMutationVariables) => {
    const result = await executeLearningOperation(
      ChangeLearningPlatformRoleDocument,
      variables,
      z.object({
        changeLearningPlatformRole: z.object({
          targetUserId: z.string().min(1),
          role: roleSchema.nullable(),
          revision: z.number().int().nonnegative().nullable(),
          changed: z.boolean(),
        }),
      })
    )
    return result.changeLearningPlatformRole
  },
  revoke: async (variables: RevokeLearningPlatformRoleMutationVariables) => {
    const result = await executeLearningOperation(
      RevokeLearningPlatformRoleDocument,
      variables,
      z.object({
        revokeLearningPlatformRole: z.object({
          targetUserId: z.string().min(1),
          role: roleSchema.nullable(),
          revision: z.number().int().nonnegative().nullable(),
          changed: z.boolean(),
        }),
      })
    )
    return result.revokeLearningPlatformRole
  },
}
