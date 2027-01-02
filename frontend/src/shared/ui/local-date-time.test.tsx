import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LocalDateTime } from './local-date-time'

const LATE_EVENING_UTC = '2027-01-31T23:30:00Z'

describe('LocalDateTime', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'Asia/Tokyo')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('should show the moment in the time zone of the browser', () => {
    render(<LocalDateTime value={LATE_EVENING_UTC} />)

    expect(screen.getByText('1 February, 08:30')).toHaveAttribute(
      'datetime',
      LATE_EVENING_UTC
    )
  })

  it('should round up when it says from when something is possible', () => {
    render(<LocalDateTime value='2027-01-31T23:30:00.001Z' roundUp />)

    expect(screen.getByText('1 February, 08:31')).toBeInTheDocument()
  })

  it('should use UTC on the server, where that time zone is unknown', () => {
    expect(
      renderToString(<LocalDateTime value={LATE_EVENING_UTC} />).replaceAll(
        '<!-- -->',
        ''
      )
    ).toContain('31 January, 23:30')
  })
})
