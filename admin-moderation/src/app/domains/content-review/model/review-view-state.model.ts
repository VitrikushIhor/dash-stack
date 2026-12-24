/** Every state a review page can be in; `loading` and `ready` are the normal path, the rest block or fail it. */
export type ReviewViewState =
  | 'loading'
  | 'ready'
  | 'private'
  | 'reason-required'
  | 'not-found'
  | 'self-moderation'
  | 'closed'
  | 'network-error'
  | 'invalid-content'
