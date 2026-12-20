import { TestBed } from '@angular/core/testing'
import { patchState } from '@ngrx/signals'
import { unprotected } from '@ngrx/signals/testing'
import { Router } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { provideConsoleRouter } from './app.config'
import { AccessStore, MAIN_APP_URL } from './shell/data'
import type { PlatformRole } from './shell/model'

type GuardCase = { role: PlatformRole | null; url: string; landsOn: string }

const CASES: readonly GuardCase[] = [
  { role: 'MODERATOR', url: '/tests/test-1', landsOn: '/tests/test-1' },
  { role: 'MODERATOR', url: '/tests/test-1/lineage', landsOn: '/' },
  { role: 'MODERATOR', url: '/cases/resolve', landsOn: '/' },
  { role: 'MODERATOR', url: '/roles', landsOn: '/' },
  { role: 'SENIOR_MODERATOR', url: '/tests/test-1/lineage', landsOn: '/tests/test-1/lineage' },
  { role: 'SENIOR_MODERATOR', url: '/cases/resolve', landsOn: '/cases/resolve' },
  { role: 'SENIOR_MODERATOR', url: '/deletion', landsOn: '/' },
  { role: 'SENIOR_MODERATOR', url: '/audit', landsOn: '/' },
  { role: 'PLATFORM_ADMIN', url: '/deletion', landsOn: '/deletion' },
  { role: 'PLATFORM_ADMIN', url: '/roles', landsOn: '/roles' },
  { role: 'PLATFORM_ADMIN', url: '/audit', landsOn: '/audit' },
  { role: null, url: '/', landsOn: '/denied' },
  { role: null, url: '/topics/topic-1', landsOn: '/denied' },
]

async function navigateAs(role: PlatformRole | null, url: string): Promise<string> {
  TestBed.configureTestingModule({
    providers: [provideConsoleRouter(), { provide: MAIN_APP_URL, useValue: 'http://main.test' }],
  })
  TestBed.inject(AccessStore).setRole(role)
  const harness = await RouterTestingHarness.create()
  await harness.navigateByUrl(url)
  return TestBed.inject(Router).url
}

async function navigateSignedOut(url: string): Promise<string> {
  TestBed.configureTestingModule({
    providers: [provideConsoleRouter(), { provide: MAIN_APP_URL, useValue: 'http://main.test' }],
  })
  const harness = await RouterTestingHarness.create()
  await harness.navigateByUrl(url)
  return TestBed.inject(Router).url
}

describe('routes with canMatchCapability', () => {
  it.each(CASES)('should send $role from $url to $landsOn', async ({ role, url, landsOn }) => {
    expect(await navigateAs(role, url)).toBe(landsOn)
  })

  it('should keep /sign-in public without a session', async () => {
    expect(await navigateSignedOut('/sign-in')).toBe('/sign-in')
  })

  it('should send an unreachable server from any console page to the unavailable page', async () => {
    TestBed.configureTestingModule({
      providers: [provideConsoleRouter(), { provide: MAIN_APP_URL, useValue: 'http://main.test' }],
    })
    patchState(unprotected(TestBed.inject(AccessStore)), { status: 'unavailable' })
    const harness = await RouterTestingHarness.create()
    await harness.navigateByUrl('/tests/test-1')

    expect(TestBed.inject(Router).url).toBe('/unavailable')
  })

  it('should send a session without a role from /sign-in to Access denied', async () => {
    expect(await navigateAs(null, '/sign-in')).toBe('/denied')
  })

  it.each([
    { url: '/', landsOn: '/sign-in?returnUrl=%2F' },
    { url: '/tests/test-1?tab=2', landsOn: '/sign-in?returnUrl=%2Ftests%2Ftest-1%3Ftab%3D2' },
    { url: '/roles', landsOn: '/sign-in?returnUrl=%2Froles' },
  ])('should send $url without a session to $landsOn', async ({ url, landsOn }) => {
    expect(await navigateSignedOut(url)).toBe(landsOn)
  })

  it('should send an unknown path to Find content', async () => {
    expect(await navigateAs('MODERATOR', '/missing/page')).toBe('/')
  })
})
