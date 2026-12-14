# ADR-0010: Modular monolith with enforced bounded-context boundaries

- Status: Proposed
- Date: 2026-12-14
- Scope: backend module structure and dependencies

## Context

The backend modules follow hexagonal layering internally, but cross each other's boundaries: deep relative imports into other modules' `domain`, `infrastructure` and `presentation` folders, repositories reading tables owned by other modules (`task` reads `membership`, `storage` reads `organization`), a type-level cycle between `organization` and `user`, and no automated check. The product plans to extract AI, scheduling and chat into separate services written in other languages.

## Decision

Keep a single NestJS deployable, organised as bounded contexts under `src/modules/*` (see `docs/architecture/02-bounded-contexts.md`). Each context owns its tables exclusively and exposes only a `contracts/` folder (facade interfaces with `Symbol` tokens, read models, integration events). Shared types live in `src/shared-kernel`; infrastructure lives in `src/platform`. `dependency-cruiser` enforces the rules in CI. Authentication becomes a global guard with an explicit `@Public()` opt-out.

## Consequences

Extraction of a context into a service becomes an adapter swap behind the same facade. The migration is incremental (seven PRs listed in `04-backend-structure.md`). Facades add a thin layer of code and require batch methods to avoid N+1 calls. Existing cross-context foreign keys stay until a context is extracted, but cross-context `include` is forbidden.
