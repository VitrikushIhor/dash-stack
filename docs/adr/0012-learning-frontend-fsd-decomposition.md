# ADR-0012: Decompose the Learning frontend into FSD layers

- Status: Accepted
- Date: 2026-12-12
- Scope: Learning frontend structure (`frontend/src`)
- Related: [Learning architecture](0010-learning-tests-and-topics.md), [GraphQL codegen](0011-learning-graphql-codegen.md), [TD-004](../tech-debt/TD-004-learning-frontend-fsd.md)

## Context

The whole Learning frontend lives in one slice, `views/learning` (148 files: `api` 33, `model` 42, `ui` 48, the rest tests). It owns the GraphQL transport and generated contracts, queries and mutations, Zod schemas, test and topic editors, the player, catalogs and libraries. The only import from a lower layer is `@/entities/user`.

This breaks the project rules: `views` only compose screens, while business logic, actions and queries belong to `features` or `entities` (`.agents/rules/frontend.md` section 9, `frontend/ARCHITECTURE.md`). ADR-0010 asked for shared question display below its editor and player consumers; ADR-0010's "follow the project's `views` convention" was read as "put everything in `views`". `lint:fsd` cannot detect it: a single slice has no cross-slice imports to forbid.

## Decision

Move the code to the layers below. Every step is a pure move (`git mv`, import and public API updates). No behavior, names or tests change.

```text
shared/api/graphql/            domain-neutral GraphQL transport (executeGraphqlOperation, GraphqlApiError)
entities/learning/api/graphql/ Learning operations/*.graphql, generated/graphql.ts, learning client
entities/learning/             model, lib, api (adapters, query keys, queries), shared ui and UX hooks
features/learning/             group (steiger limits ungrouped slices per layer to 20)
  catalog-filters              nuqs parsers and hooks for catalogs and owned libraries
  create-test                  create-topic
  take-test                    study-topic
  edit-test                    edit-topic              delete-topic
widgets/learning/              group
  catalog                      owned-library           topic-editor
views/learning/                11 thin pages, loading skeletons, page hooks
```

- One entity, `entities/learning`. Tests and topics share English level, visibility and document types, so two entities would need FSD `@x` cross-imports, which the project does not use yet. Revisit when the entity grows.
- The generic GraphQL transport lives in `shared/api/graphql` and knows no domain. Learning's operations, generated contract and thin client (`LearningApiError`, `executeLearningOperation`) live in `entities/learning/api/graphql`, so another module can add its own schema without touching Learning. Supersedes the earlier decision to keep the codegen client in `shared/api`.
- Confirmation, navigation-warning and page-lifetime hooks are used by several features (both editors, the player), so they live in the entity.
- The editor of a topic composes two features (edit and delete), so it is a widget. The test editor is a single feature and needs no widget.
- Exception to "move only": `learning-catalog-search-params.ts` and `learning-owned-library-search-params.ts` import `nuqs/server` while their types are needed by entity API adapters. Types and constants go to `entities/learning/model/learning-catalog-filters.ts`; parsers go to `features/learning/catalog-filters/model`. No `search-params.server.ts` is added because no server component uses it; knip would flag it.
- `validate-learning-publication.ts` is a pure publication rule exercised by the entity's own tests, so it lives in `entities/learning/model`, not in the test-editor feature.
- Gap-question test factories are shared by entity and editor tests. They are exposed through a separate `entities/learning/testing.ts` entry (steiger accepts it, as it does `server.ts`), not through the production `index.ts`.
- The topic draft and topic player schemas each define `LearningMaterialBlock` and `LearningMaterialInlineNode`. The entity exports the draft ones under their names; the player ones stay internal to the entity (`LearningTopicMaterials` consumes them) until TD-005 removes the duplication.
- Two exports would share the name `LearningSourceAttribution` (the data type and the component). The entity exports the component under that name and the type as `LearningSourceAttributionData`.
- Feature slices live in the group `features/learning/*` (and widgets in `widgets/learning/*`): the `features` layer already holds 19 flat slices and steiger's `fsd/excessive-slicing` fails above 20. The project already groups slices this way (`features/account/*`).
- Loading skeletons move with the feature or widget that renders them (a feature cannot import from `views`); `views/learning/loading.ts` re-exports them from the public APIs.
- Order is bottom-up (shared, entity model, entity api, entity ui, features, widgets, views). A file moves only when everything it imports is already below it. PRs are merged one at a time so renames do not conflict.

Findings that are not moves (large schema file, god hook, duplicated types, error matching by message, magic limits) are recorded in [TD-005](../tech-debt/TD-005-learning-followups.md) and fixed after the epic.

## Alternatives

- Keep `views/learning` and rely on its `index.ts`: leaves business logic in the wrong layer and keeps steiger blind to it.
- Two entities (`learning-test`, `learning-topic`) with `@x`: closer to canonical FSD, but introduces a new convention and cross-import surface for one feature.
- Move and clean up in the same PRs: fewer PRs, but each is harder to review and a regression cannot be told apart from a rename.

## Consequences

Layers match the rest of the project and steiger can enforce boundaries between the new slices. Reviews of each PR are mostly rename diffs (`git diff -M`). During the epic `views/learning` imports moved code through public APIs, which is an allowed direction. Cost: about ten PRs, and temporary path churn in imports. ADR-0011 and the implementation handoff point to the new generated file path (see below).
