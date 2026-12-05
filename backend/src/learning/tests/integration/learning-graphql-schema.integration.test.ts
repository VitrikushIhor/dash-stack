import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

describe('Learning GraphQL schema artifact', () => {
  it('should_check_the_resolver_contract_without_booting_application_services_or_writing_the_artifact', async () => {
    const artifactPath = resolve(__dirname, '../../../../schema/learning.graphql');
    const before = await readFile(artifactPath, 'utf8');

    await execFileAsync(
      process.execPath,
      [
        '-r',
        require.resolve('ts-node/register'),
        '-r',
        require.resolve('tsconfig-paths/register'),
        resolve(__dirname, '../../maintenance/export-learning-graphql-schema.ts'),
        '--check',
      ],
      { cwd: resolve(__dirname, '../../../..'), timeout: 20_000 },
    );

    expect(await readFile(artifactPath, 'utf8')).toBe(before);
  }, 25_000);
});
