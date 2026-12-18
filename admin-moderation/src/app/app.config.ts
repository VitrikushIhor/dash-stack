import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core'
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http'
import { provideRouter, withComponentInputBinding } from '@angular/router'
import { provideSpartanHlm } from '@spartan-ng/helm/utils'
import { authInterceptor } from './shared/api'
import { ThemeStore, provideAccessPort } from './shell/data'
import { routes } from './app.routes'

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
    provideAccessPort(),
    provideAppInitializer(() => {
      inject(ThemeStore)
    }),
    provideSpartanHlm(),
  ],
}
