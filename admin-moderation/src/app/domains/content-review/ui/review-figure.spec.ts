import { render, screen } from '@testing-library/angular'
import { describe, expect, it } from 'vitest'
import type { ReviewMediaStatus } from '../model'
import { ReviewFigure } from './review-figure'

function renderFigure(status: ReviewMediaStatus, src: string | null = null) {
  return render(ReviewFigure, { inputs: { status, src, caption: 'London map' } })
}

describe('ReviewFigure', () => {
  it('should announce "Loading image…" while the image loads', async () => {
    await renderFigure('loading')

    expect(screen.getByRole('status')).toHaveTextContent('Loading image…')
    expect(screen.getByText('London map')).toBeVisible()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('should show "Image unavailable" when the image cannot be read', async () => {
    await renderFigure('unavailable')

    expect(screen.getByText('Image unavailable')).toBeVisible()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('should show the loaded image with its caption as alt text', async () => {
    await renderFigure('ready', 'blob:http://localhost/1')

    expect(screen.getByRole('img', { name: 'London map' })).toHaveAttribute(
      'src',
      'blob:http://localhost/1'
    )
  })
})
