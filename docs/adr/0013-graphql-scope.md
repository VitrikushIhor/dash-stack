# ADR-0013: GraphQL only for the Assessment context

- Status: Proposed
- Date: 2026-12-14
- Scope: API protocols

## Context

The product direction mentions GraphQL for topics and tests. The existing API is REST with Swagger, a Next.js BFF proxy and TanStack Query caching. Tests are deep trees (test → sections → questions → options, plus attempts and answers) viewed through very different screens: authoring, taking a test, teacher review.

## Decision

Add a code-first GraphQL endpoint (`@nestjs/graphql` with Apollo, because the app runs on Express) for Assessment, and later Courses. Resolvers call the same use cases as REST would; authorization stays in use cases. DataLoader on every relation field, depth and complexity limits, introspection off in production, automatic persisted queries. Separate read models for authors and students so correct answers never reach a student before submission. Everything else stays REST; commands across the product stay REST or GraphQL mutations owned by Assessment only. The web client uses `graphql-request` with GraphQL Code Generator and keeps TanStack Query as the only cache.

## Consequences

Two API styles to maintain, limited to one context. HTTP/CDN caching does not apply to GraphQL; Assessment data is per-user anyway. If GraphQL brings no benefit after the Assessment MVP, the cost of removing it is contained to one module.
