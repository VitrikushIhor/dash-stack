import { expect, request, type APIRequestContext } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { E2E_PASSWORD, type Account, type PlatformRole } from './accounts'
import { E2E_ENV } from './e2e-env'

/** Copied from the backend, as the console does (TD-009). */
const CONFIRMATIONS = {
  lineageBlock: 'CONFIRM_LEARNING_LINEAGE_BLOCK',
  caseResolution: 'CONFIRM_LEARNING_MODERATION_CASE_RESOLUTION',
  roleChange: 'CONFIRM_PLATFORM_ROLE_CHANGE',
} as const

const graphqlEnvelope = z.object({
  data: z.unknown().nullable().optional(),
  errors: z.array(z.object({ message: z.string() })).optional(),
})

const roleAssignmentsSchema = z.object({
  learningPlatformRoleAssignments: z.object({
    assignments: z.array(
      z.object({ userId: z.string(), role: z.string(), revision: z.number().int() })
    ),
    endCursor: z.string().nullable(),
    hasNextPage: z.boolean(),
  }),
})

type RoleAssignmentsPage = z.infer<typeof roleAssignmentsSchema>

type RoleAssignment = { readonly role: string; readonly revision: number }

/**
 * The backend API as one signed-in account, for arranging state the flow under test does not
 * cover (content to moderate, roles before a run, a case to purge). Sends the console's Origin,
 * because `CsrfOriginGuard` rejects cookie-bearing POSTs from other origins.
 */
export class StaffApi {
  private constructor(private readonly context: APIRequestContext) {}

  /** Reuses a console session saved by the setup project: no extra sign-in, no rate limit. */
  static async fromStorageState(storageState: string): Promise<StaffApi> {
    return new StaffApi(await StaffApi.newContext(storageState))
  }

  static async signIn(account: Account): Promise<StaffApi> {
    const context = await StaffApi.newContext()
    const response = await context.post('/api/auth/login', {
      data: { email: account.email, password: E2E_PASSWORD },
    })
    expect(response.ok(), `sign-in of ${account.email}`).toBe(true)
    return new StaffApi(context)
  }

  private static newContext(storageState?: string): Promise<APIRequestContext> {
    return request.newContext({
      baseURL: E2E_ENV.backendUrl,
      storageState,
      extraHTTPHeaders: { Origin: E2E_ENV.consoleOrigin },
    })
  }

  async dispose(): Promise<void> {
    await this.context.dispose()
  }

  async graphql<T>(
    query: string,
    variables: Record<string, unknown>,
    schema: z.ZodType<T>
  ): Promise<T> {
    const response = await this.context.post('/graphql', { data: { query, variables } })
    const body = graphqlEnvelope.parse(await response.json())
    if (body.errors?.length) {
      throw new Error(`GraphQL error: ${body.errors.map((error) => error.message).join('; ')}`)
    }
    return schema.parse(body.data)
  }

  /** Creates, publishes and opens to everyone a one-question test owned by this account. */
  async createPublicTest(title: string): Promise<string> {
    const { createLearningTest } = await this.graphql(
      'mutation { createLearningTest { testId revision } }',
      {},
      z.object({ createLearningTest: z.object({ testId: z.string(), revision: z.number() }) })
    )
    const { testId } = createLearningTest
    const { saveLearningTestDraft } = await this.graphql(
      `mutation Save($testId: ID!, $expectedRevision: Int!, $content: LearningJSON!) {
        saveLearningTestDraft(testId: $testId, expectedRevision: $expectedRevision, content: $content) { revision }
      }`,
      {
        testId,
        expectedRevision: createLearningTest.revision,
        content: singleChoiceContent(title),
      },
      z.object({ saveLearningTestDraft: z.object({ revision: z.number() }) })
    )
    const expectedRevision = saveLearningTestDraft.revision
    const publication = await this.graphql(
      `mutation Ticket($testId: ID!, $expectedRevision: Int!) {
        issueLearningTestPublicationTicket(testId: $testId, expectedRevision: $expectedRevision) { ticket }
      }`,
      { testId, expectedRevision },
      z.object({ issueLearningTestPublicationTicket: z.object({ ticket: z.string() }) })
    )
    await this.graphql(
      `mutation Publish($testId: ID!, $expectedRevision: Int!, $ticket: String!) {
        publishLearningTest(testId: $testId, expectedRevision: $expectedRevision, ticket: $ticket) { versionNumber }
      }`,
      { testId, expectedRevision, ticket: publication.issueLearningTestPublicationTicket.ticket },
      z.object({ publishLearningTest: z.object({ versionNumber: z.number() }) })
    )
    await this.makePublic(testId)
    return testId
  }

  private async makePublic(testId: string): Promise<void> {
    const { learningTestDraft } = await this.graphql(
      'query Draft($testId: ID!) { learningTestDraft(testId: $testId) { accessRevision } }',
      { testId },
      z.object({ learningTestDraft: z.object({ accessRevision: z.number() }) })
    )
    const variables = {
      testId,
      expectedAccessRevision: learningTestDraft.accessRevision,
      visibility: 'PUBLIC',
    }
    const { issueLearningTestVisibilityTicket } = await this.graphql(
      `mutation Ticket($testId: ID!, $expectedAccessRevision: Int!, $visibility: LearningTestVisibility!) {
        issueLearningTestVisibilityTicket(testId: $testId, expectedAccessRevision: $expectedAccessRevision, visibility: $visibility) { ticket }
      }`,
      variables,
      z.object({ issueLearningTestVisibilityTicket: z.object({ ticket: z.string() }) })
    )
    await this.graphql(
      `mutation Visibility($testId: ID!, $expectedAccessRevision: Int!, $visibility: LearningTestVisibility!, $ticket: String!) {
        changeLearningTestVisibility(testId: $testId, expectedAccessRevision: $expectedAccessRevision, visibility: $visibility, ticket: $ticket) { visibility }
      }`,
      { ...variables, ticket: issueLearningTestVisibilityTicket.ticket },
      z.object({ changeLearningTestVisibility: z.object({ visibility: z.literal('PUBLIC') }) })
    )
  }

  /** Blocks the test's lineage and returns the case ID (senior moderator or admin). */
  async blockLineage(testId: string, reason: string): Promise<string> {
    const { previewLearningTestLineageBlockImpact } = await this.graphql(
      `query Preview($testId: ID!) {
        previewLearningTestLineageBlockImpact(testId: $testId) { scopeRevision }
      }`,
      { testId },
      z.object({
        previewLearningTestLineageBlockImpact: z.object({ scopeRevision: z.number() }),
      })
    )
    const { blockLearningTestLineage } = await this.graphql(
      `mutation Block($testId: ID!, $expectedScopeRevision: Int!, $reason: String!, $confirmation: String!, $idempotencyKey: String!) {
        blockLearningTestLineage(testId: $testId, expectedScopeRevision: $expectedScopeRevision, reason: $reason, confirmation: $confirmation, idempotencyKey: $idempotencyKey) { caseId }
      }`,
      {
        testId,
        expectedScopeRevision: previewLearningTestLineageBlockImpact.scopeRevision,
        reason,
        confirmation: CONFIRMATIONS.lineageBlock,
        idempotencyKey: randomUUID(),
      },
      z.object({ blockLearningTestLineage: z.object({ caseId: z.string() }) })
    )
    return blockLearningTestLineage.caseId
  }

  async resolveCase(caseId: string, reason: string): Promise<void> {
    await this.graphql(
      `mutation Resolve($caseId: ID!, $reason: String!, $confirmation: String!, $idempotencyKey: String!) {
        resolveLearningModerationCase(caseId: $caseId, reason: $reason, confirmation: $confirmation, idempotencyKey: $idempotencyKey) { state }
      }`,
      { caseId, reason, confirmation: CONFIRMATIONS.caseResolution, idempotencyKey: randomUUID() },
      z.object({ resolveLearningModerationCase: z.object({ state: z.literal('CLOSED') }) })
    )
  }

  /** Puts the account in the given role, or removes its role for `null` (administrator only). */
  async setRole(userId: string, role: PlatformRole | null, reason: string): Promise<void> {
    const current = (await this.roleAssignments()).get(userId)
    if ((current?.role ?? null) === role) return

    if (role === null && current) {
      await this.graphql(
        `mutation Revoke($targetUserId: ID!, $expectedRevision: Int!, $reason: String!, $confirmation: String!, $idempotencyKey: String!) {
          revokeLearningPlatformRole(targetUserId: $targetUserId, expectedRevision: $expectedRevision, reason: $reason, confirmation: $confirmation, idempotencyKey: $idempotencyKey) { targetUserId }
        }`,
        {
          targetUserId: userId,
          expectedRevision: current.revision,
          reason,
          confirmation: CONFIRMATIONS.roleChange,
          idempotencyKey: randomUUID(),
        },
        z.object({ revokeLearningPlatformRole: z.object({ targetUserId: z.string() }) })
      )
      return
    }
    await this.graphql(
      `mutation Change($targetUserId: ID!, $role: LearningPlatformRole!, $expectedRevision: Int, $reason: String!, $confirmation: String!, $idempotencyKey: String!) {
        changeLearningPlatformRole(targetUserId: $targetUserId, role: $role, expectedRevision: $expectedRevision, reason: $reason, confirmation: $confirmation, idempotencyKey: $idempotencyKey) { changed }
      }`,
      {
        targetUserId: userId,
        role,
        expectedRevision: current?.revision ?? null,
        reason,
        confirmation: CONFIRMATIONS.roleChange,
        idempotencyKey: randomUUID(),
      },
      z.object({ changeLearningPlatformRole: z.object({ changed: z.boolean() }) })
    )
  }

  private async roleAssignments(): Promise<Map<string, RoleAssignment>> {
    const assignments = new Map<string, RoleAssignment>()
    let afterUserId: string | null = null
    for (;;) {
      const { learningPlatformRoleAssignments: page }: RoleAssignmentsPage = await this.graphql(
        `query Roles($afterUserId: ID) {
          learningPlatformRoleAssignments(first: 100, afterUserId: $afterUserId) {
            assignments { userId role revision } endCursor hasNextPage
          }
        }`,
        { afterUserId },
        roleAssignmentsSchema
      )
      for (const { userId, role, revision } of page.assignments) {
        assignments.set(userId, { role, revision })
      }
      if (!page.hasNextPage || page.endCursor === null) return assignments
      afterUserId = page.endCursor
    }
  }
}

function richText(text: string) {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  }
}

/** Draft shape accepted by `saveLearningTestDraft` (backend `learning-test-draft.schema.ts`). */
function singleChoiceContent(title: string) {
  return {
    schemaVersion: 1,
    title,
    description: 'Seeded by the moderation console E2E suite.',
    groups: [
      {
        groupId: 'group-1',
        title: 'Vocabulary',
        instruction: richText('Choose one answer.'),
        material: { schemaVersion: 1, type: 'doc', content: [] },
        questions: [
          {
            questionId: 'question-1',
            kind: 'SINGLE_CHOICE',
            prompt: richText('Which word is a noun?'),
            options: [
              { optionId: 'option-a', label: richText('table') },
              { optionId: 'option-b', label: richText('quickly') },
            ],
            solution: { correctOptionId: 'option-a' },
            explanation: richText('A table is a thing.'),
          },
        ],
      },
    ],
  }
}
