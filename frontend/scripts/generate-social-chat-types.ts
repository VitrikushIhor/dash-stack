import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { format, resolveConfig } from 'prettier'
import { createClient } from '@hey-api/openapi-ts'

const INPUT = '../social-chat/openapi/social-chat.json'
const OUTPUT = 'src/shared/api/social-api/generated/social-chat.ts'

async function generateSource(): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), 'social-chat-types-'))

  try {
    await createClient({
      input: INPUT,
      output: { path: folder, entryFile: false },
      plugins: [{ name: '@hey-api/typescript', enums: 'javascript' }],
      logs: { level: 'silent', file: false },
    })

    return await readFile(join(folder, 'types.gen.ts'), 'utf8')
  } finally {
    await rm(folder, { recursive: true })
  }
}

const content = await format(await generateSource(), {
  ...(await resolveConfig(OUTPUT)),
  filepath: OUTPUT,
})

if (process.argv.includes('--check')) {
  const current = await readFile(OUTPUT, 'utf8').catch(() => null)
  if (current !== content)
    throw new Error(
      `${OUTPUT} is stale. Run pnpm --filter frontend social-chat:generate.`
    )
} else {
  await mkdir(dirname(OUTPUT), { recursive: true })
  await writeFile(OUTPUT, content)
}
