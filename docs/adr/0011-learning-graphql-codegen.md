# ADR-0011: Generate Learning GraphQL operation contracts

- Status: Accepted (file locations superseded by ADR-0012)
- Date: 2026-11-11
- Scope: Learning frontend GraphQL API and development tooling
- Related: [Learning architecture](0010-learning-tests-and-topics.md), [FSD decomposition](0012-learning-frontend-fsd-decomposition.md)

## Context

The Learning frontend sent handwritten operation strings and selected response fields using an unchecked string. Runtime Zod validation caught incompatible responses only after a request. TypeScript could not detect a renamed GraphQL field, missing variable or invalid visibility value while developing.

## Decision

Export a sorted SDL artifact at `backend/schema/learning.graphql` using Nest's `GraphQLSchemaFactory` with the real Learning resolver and scalar classes. The exporter creates only `GraphQLSchemaBuilderModule`; it does not start the application, access a database, require session secrets or enable production introspection. Extend its resolver list when adding another Learning resolver.

Keep readable operations in `frontend/src/entities/learning/api/graphql/operations/*.graphql`. Use GraphQL Code Generator to validate them against the artifact and generate operation variables, results and typed string documents in `frontend/src/entities/learning/api/graphql/generated/graphql.ts`. Import the generated documents directly; do not ship a query registry or GraphQL AST parser to the browser. Keep the existing fetch transport, same-origin proxy, cookie refresh, timeout, TanStack Query and explicit original-ticket retry behavior.

The transport infers variable types from the document, validates the GraphQL envelope and complete operation data, and returns the Zod-validated result. It rejects partial data with GraphQL errors without automatically retrying mutations. API adapters explicitly select their result field. Map `LearningJSON` input/output to `unknown` and validate its content with the existing Zod schemas; generated types do not replace runtime validation.

`pnpm --filter frontend graphql:generate` exports the backend schema and regenerates formatted frontend contracts. `graphql:check` performs both checks without updating artifacts and is part of frontend validation. Commit the SDL and generated file together with operation changes. The generator wrapper keeps the plugin's optional metadata typed as `unknown`, rather than suppressing lint for its hardcoded `any`; no application response is asserted to a generated type.

## Dependencies and alternatives

Add only development dependencies: `@graphql-codegen/cli` 7.4.6, the `typescript-operations` 6.2.0 and `typed-document-node` 7.2.0 plugins, `@graphql-typed-document-node/core` 3.2.0 and `graphql` 16.14.2. These MIT-licensed packages belong to the maintained GraphQL Code Generator/GraphQL toolchain. GraphQL matches the existing backend version. These generator versions support Node 22.12 and use patched GraphQL Tools dependencies; newer major releases require Node 22.18 or newer. Pins avoid an implicit toolchain upgrade. The operations plugin generates its required schema types, so do not also generate full schema types into the same file.

This increases development installation size and requires maintaining generated artifacts, but adds no GraphQL client library to the browser runtime. Apollo Client would duplicate the existing query cache. `graphql-request` would replace a working fetch transport without solving schema validation by itself. The client preset generates a document registry and other helpers that this slice does not need, so use the individual plugins. Continue to review dependency advisories and compatibility on deliberate upgrades.

## Consequences

Invalid operations fail generation, incorrect variables fail TypeScript, and schema or generated-output drift fails `graphql:check`. Developers can generate without a running backend. The artifact covers the current Learning resolver; it is not a replacement for GraphQL security/integration tests or runtime JSON validation. No database or public GraphQL contract changes are introduced.
