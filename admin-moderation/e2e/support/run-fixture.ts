import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { RUN_FIXTURE_FILE } from './accounts'

const runFixtureSchema = z.object({
  userIds: z.object({
    admin: z.string(),
    senior: z.string(),
    downgrade: z.string(),
    target: z.string(),
  }),
  tests: z.object({
    review: z.object({ id: z.string(), title: z.string() }),
    block: z.object({ id: z.string(), title: z.string() }),
    purge: z.object({ id: z.string(), title: z.string() }),
  }),
})

export type RunFixture = z.infer<typeof runFixtureSchema>

/** Written by `staff.setup.ts` for this run: fresh content, so runs never share moderation state. */
export function readRunFixture(): RunFixture {
  return runFixtureSchema.parse(JSON.parse(readFileSync(RUN_FIXTURE_FILE, 'utf8')))
}
