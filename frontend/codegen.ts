import type { CodegenConfig } from '@graphql-codegen/cli'

const config: CodegenConfig = {
  schema: '../backend/schema/learning.graphql',
  documents: 'src/shared/api/learning-graphql/operations/*.graphql',
  generates: {
    'src/shared/api/learning-graphql/generated/graphql.ts': {
      plugins: ['typescript-operations', 'typed-document-node'],
      config: {
        documentMode: 'string',
        useTypeImports: true,
        enumsAsTypes: true,
        strictScalars: true,
        defaultScalarType: 'unknown',
        scalars: {
          ID: { input: 'string', output: 'string' },
          LearningJSON: { input: 'unknown', output: 'unknown' },
          DateTime: { input: 'string', output: 'string' },
        },
      },
    },
  },
}

export default config
