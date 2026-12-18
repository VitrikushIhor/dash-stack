import { InjectionToken } from '@angular/core'

/**
 * Origin of the main Dash Stack app, for "Back to Dash Stack" and "Forgot password?" (§11).
 * `app.config.ts` provides it from `environment.mainAppUrl`; components never hardcode it.
 */
export const MAIN_APP_URL = new InjectionToken<string>('am.main-app-url')
