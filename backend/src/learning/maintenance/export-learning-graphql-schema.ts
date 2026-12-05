import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { Logger } from '@nestjs/common';
import { buildLearningGraphqlSchema } from './build-learning-graphql-schema';

async function main(): Promise<void> {
  const schema = await buildLearningGraphqlSchema();
  const path = resolve(__dirname, '../../..', 'schema/learning.graphql');

  if (process.argv.includes('--check')) {
    if ((await readFile(path, 'utf8')) !== schema) {
      throw new Error('Learning schema is stale. Run pnpm --filter frontend graphql:generate.');
    }
    return;
  }

  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, schema);
}

void main().catch((error: unknown) => {
  new Logger('LearningSchemaExport').error(
    error instanceof Error ? error.message : 'Learning schema export failed',
  );
  process.exitCode = 1;
});
