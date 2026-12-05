import type { CodegenConfig } from '@graphql-codegen/cli'

const config: CodegenConfig = {
  schema: '../backend/schema/learning.graphql',
  documents: 'src/views/learning/api/operations/*.graphql',
  generates: {
    'src/views/learning/api/generated/graphql.ts': {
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
