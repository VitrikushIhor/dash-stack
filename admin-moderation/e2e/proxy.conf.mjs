// Dev-server proxy for the E2E run: the same routes as proxy.conf.json, aimed at the isolated
// backend on its own port instead of the development backend on 8000.
const target = process.env.E2E_BACKEND_URL ?? 'http://localhost:18000'

export default {
  '/graphql': { target, secure: false },
  '/api': { target, secure: false },
}
