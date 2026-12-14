# ADR-0011: Integration events with a transactional outbox

- Status: Proposed
- Date: 2026-12-14
- Scope: asynchronous communication between bounded contexts

## Context

Upcoming features (booking with Meet/Teams, AI generation, notifications, assignments completed by study sessions and test attempts) need one context to react to changes in another. Calling another context's write use cases couples them, and publishing to a queue after commit loses events when the process crashes between the two writes.

## Decision

Contexts publish versioned integration events defined in `contracts/events`. A use case writes the event to `outbox_events` inside the same Prisma transaction as its business data. A single active relay process reads unpublished rows with `FOR UPDATE SKIP LOCKED` and hands them to the transport (ADR-0012). Delivery is at-least-once; every consumer is idempotent through `inbox_events (event_id, consumer)` or a natural unique key. The envelope carries `id` (UUIDv7/ULID), `type`, `version`, `occurredAt`, `correlationId`, `causationId`, `actor` and `payload`. The implementation is in-house in `src/platform/outbox`, covered by integration tests on real PostgreSQL.

## Consequences

No lost or phantom events. Consumers see eventual consistency (target p95 under 2 seconds). Outbox and inbox tables need retention (partition or periodic delete of published rows older than 7 days). Breaking payload changes are published as a new version alongside the old one until consumers migrate.
