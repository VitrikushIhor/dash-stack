import { TestBed } from '@angular/core/testing'
import { Router, provideRouter } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { routes } from './app.routes'
import { AccessStore } from './shell/data'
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
  TestBed.configureTestingModule({ providers: [provideRouter(routes)] })
  TestBed.inject(AccessStore).setRole(role)
  const harness = await RouterTestingHarness.create()
  await harness.navigateByUrl(url)
  return TestBed.inject(Router).url
}

describe('routes with canMatchCapability', () => {
  it.each(CASES)('should send $role from $url to $landsOn', async ({ role, url, landsOn }) => {
    expect(await navigateAs(role, url)).toBe(landsOn)
  })

  it('should keep /sign-in public without a role', async () => {
    expect(await navigateAs(null, '/sign-in')).toBe('/sign-in')
  })

  it('should send an unknown path to Find content', async () => {
    expect(await navigateAs('MODERATOR', '/missing/page')).toBe('/')
  })
})
