import { provideHttpClient, withInterceptors } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { Router } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { screen } from '@testing-library/angular'
import userEvent from '@testing-library/user-event'
import { provideConsoleRouter } from './app.config'
import { authInterceptor } from './shared/api'
import { AccessStore, provideAccessPort } from './shell/data'

const GRAPHQL_URL = '/graphql'

async function openUnavailablePage(): Promise<HttpTestingController> {
  TestBed.configureTestingModule({
    providers: [
      provideConsoleRouter(),
      provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
      provideAccessPort(),
    ],
  })
  const http = TestBed.inject(HttpTestingController)
  const startup = TestBed.inject(AccessStore).load()
  http.expectOne(GRAPHQL_URL).error(new ProgressEvent('error'))
  await startup
  await RouterTestingHarness.create('/')
  return http
}

describe('ServerUnavailable', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify())

  it('should explain that the server could not be reached and offer to try again', async () => {
    await openUnavailablePage()

    expect(TestBed.inject(Router).url).toBe('/unavailable')
    expect(screen.getByRole('heading', { name: 'Couldn’t reach the server' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible()
  })

  it('should return to the console once the role can be read again', async () => {
    const http = await openUnavailablePage()

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    http.expectOne(GRAPHQL_URL).flush({ data: { myLearningPlatformRole: 'MODERATOR' } })

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'))
    expect(TestBed.inject(AccessStore).status()).toBe('ready')
    http.match('/api/me').forEach((request) => request.flush({}))
  })

  it('should stay on the page while the server is still down', async () => {
    const http = await openUnavailablePage()

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    http.expectOne(GRAPHQL_URL).error(new ProgressEvent('error'))

    await vi.waitFor(() => expect(TestBed.inject(AccessStore).status()).toBe('unavailable'))
    expect(TestBed.inject(Router).url).toBe('/unavailable')
  })
})
