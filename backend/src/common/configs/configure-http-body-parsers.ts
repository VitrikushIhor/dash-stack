import { json, urlencoded, type Express } from 'express';
import { HttpBodyLimit } from './http-body.constants';

export function configureHttpBodyParsers(app: Express): void {
  app.use('/graphql', json({ limit: HttpBodyLimit.learningGraphqlJson }));
  app.use(json({ limit: HttpBodyLimit.json }));
  app.use(urlencoded({ extended: true, limit: HttpBodyLimit.urlEncoded }));
}
