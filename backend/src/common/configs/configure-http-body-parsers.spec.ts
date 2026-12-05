import express, { type Express } from 'express';
import type { Server } from 'node:http';
import { configureHttpBodyParsers } from './configure-http-body-parsers';

describe('HTTP body parser limits', () => {
  let app: Express;
  let server: Server;
  let origin: string;

  beforeAll(async () => {
    app = express();
    configureHttpBodyParsers(app);
    app.post('/graphql', (request, response) => {
      const payload: unknown = request.body;
      const query =
        typeof payload === 'object' && payload !== null ? Reflect.get(payload, 'query') : undefined;
      if (typeof query !== 'string') return response.sendStatus(400);
      response.status(200).json({ length: query.length });
    });
    app.post('/api/graphql', (_request, response) => response.sendStatus(200));
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected TCP address');
    origin = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  });

  it('should_accept_learning_graphql_payloads_larger_than_the_default_limit', async () => {
    const query = 'x'.repeat(6 * 1024 * 1024);
    const response = await fetch(`${origin}/graphql`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ length: query.length });
  });

  it('should_not_apply_the_learning_limit_to_the_prefixed_non_graphql_route', async () => {
    const query = 'x'.repeat(6 * 1024 * 1024);
    const response = await fetch(`${origin}/api/graphql`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query }),
    });

    expect(response.status).toBe(413);
  });
});
