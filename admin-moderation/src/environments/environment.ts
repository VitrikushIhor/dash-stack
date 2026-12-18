/**
 * Build-time settings (ARCHITECTURE.md §11). Only the local development host exists so far; the
 * production host of the main app is an open point in TD-009.
 */
export const environment = {
  /** Main Dash Stack app: "Back to Dash Stack" and "Forgot password?". */
  mainAppUrl: 'http://localhost:3000',
}
