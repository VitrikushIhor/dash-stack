import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core'
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http'
import { provideRouter, withAutoCleanupInjectors, withComponentInputBinding } from '@angular/router'
import { provideSpartanHlm } from '@spartan-ng/helm/utils'
import { environment } from '../environments/environment'
import { authInterceptor } from './shared/api'
import { AccessStore, MAIN_APP_URL, ThemeStore, provideAccessPort } from './shell/data'
import { routes } from './app.routes'

/**
 * Router setup shared with the specs. `withAutoCleanupInjectors` destroys a route's injector when
 * the route closes, so feature stores provided on it die with it (§6, §8.3).
 */
export function provideConsoleRouter() {
  return provideRouter(routes, withComponentInputBinding(), withAutoCleanupInjectors())
}

/** Startup (§9): the role is known before the first navigation runs the guards. */
export function loadAccessOnStartup(): Promise<void> {
  return inject(AccessStore).load()
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideConsoleRouter(),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
    provideAccessPort(),
    { provide: MAIN_APP_URL, useValue: environment.mainAppUrl },
    provideAppInitializer(() => {
      inject(ThemeStore)
      return loadAccessOnStartup()
    }),
    provideSpartanHlm(),
  ],
}
