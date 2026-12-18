import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { App } from './app'

describe('App', () => {
  it('should_render_the_router_outlet_without_sample_content', async () => {
    TestBed.configureTestingModule({ imports: [App], providers: [provideRouter([])] })
    const fixture = TestBed.createComponent(App)
    await fixture.whenStable()

    const host: HTMLElement = fixture.nativeElement
    expect(host.querySelector('router-outlet')).not.toBeNull()
    expect(host.textContent?.trim()).toBe('')
  })
})
