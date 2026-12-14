# ADR-0012: BullMQ on Redis now, RabbitMQ when services in other languages appear

- Status: Proposed
- Date: 2026-12-14
- Scope: transport for background jobs and integration events

## Context

The platform needs background jobs (email, import/export, image processing, AI calls, meeting creation, maintenance) and a transport for integration events. Redis is needed anyway for caching, rate limiting and the socket.io adapter. Later, a Python AI service and an ASP.NET Core scheduling service must consume and publish the same events. Kafka offers replay and high throughput but is operationally heavy for the expected scale.

## Decision

Phases 1–2: BullMQ on Redis carries background jobs and event delivery from the outbox relay to in-process handlers. Phase 3 onwards: RabbitMQ (topic exchange `dash.events`, a queue per consumer, dead-letter exchange `dash.dlx`) is the cross-service bus; BullMQ stays for jobs internal to the Node services. Event contracts are JSON Schema files from which TypeScript, Pydantic and C# types are generated. Kafka is reconsidered only for high-volume learning analytics.

## Consequences

One new infrastructure dependency now (Redis) instead of two. Moving events to RabbitMQ replaces the relay's transport adapter, not module code. Redis must be configured for persistence (AOF) and `maxmemory-policy noeviction` on the BullMQ instance, which is why cache and queues should use separate Redis databases or instances in production.
