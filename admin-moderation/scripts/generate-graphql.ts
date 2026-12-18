import { generate, loadCodegenConfig } from '@graphql-codegen/cli'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { format, resolveConfig } from 'prettier'

const check = process.argv.includes('--check')
const loaded = await loadCodegenConfig({ configFilePath: 'codegen.ts' })
if (!loaded) throw new Error('GraphQL Codegen configuration could not be loaded.')
const outputs = await generate(loaded.config, false)

for (const output of outputs) {
  // The string-document plugin hardcodes `any` for optional metadata; keep our generated boundary unknown.
  const source = output.content.replaceAll(
    'Record<string, any> | undefined',
    'Record<string, unknown> | undefined'
  )
  const content = await format(source, {
    ...(await resolveConfig(output.filename)),
    filepath: output.filename,
  })

  if (check) {
    const current = await readFile(output.filename, 'utf8')
    if (current !== content)
      throw new Error(
        `${output.filename} is stale. Run pnpm --filter admin-moderation graphql:generate.`
      )
  } else {
    await mkdir(dirname(output.filename), { recursive: true })
    await writeFile(output.filename, content)
  }
}
