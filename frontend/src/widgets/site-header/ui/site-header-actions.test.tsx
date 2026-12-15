import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SiteHeaderActions } from './site-header-actions'

describe('SiteHeaderActions', () => {
  it('should_render_a_stable_fallback_on_the_server', () => {
    const markup = renderToString(
      <SiteHeaderActions fallback={<span>Header controls</span>}>
        <button>Radix control</button>
      </SiteHeaderActions>
    )

    expect(markup).toContain('Header controls')
    expect(markup).not.toContain('Radix control')
  })
})
