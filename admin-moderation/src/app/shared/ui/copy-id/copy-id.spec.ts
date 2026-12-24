import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { HlmToaster } from '@spartan-ng/helm/sonner'
import { render, screen } from '@testing-library/angular'
import userEvent from '@testing-library/user-event'
import { CopyId } from './copy-id'
import { type CopyIdDisplay } from './copy-id.model'

const CASE_ID = 'c7d20f4a-1e83-4b96-a2c5-90e1f3b7d6a8'

@Component({
  selector: 'am-copy-id-host',
  imports: [CopyId, HlmToaster],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <am-copy-id [value]="value()" label="Case ID" [display]="display()" />
    <hlm-toaster />
  `,
})
class CopyIdHost {
  readonly value = input(CASE_ID)
  readonly display = input<CopyIdDisplay>('short')
}

describe('CopyId', () => {
  async function setup(inputs: { value?: string; display?: CopyIdDisplay } = {}) {
    const user = userEvent.setup()
    const view = await render(CopyIdHost, { inputs })
    return { user, ...view }
  }

  describe('display', () => {
    it('should show the first eight characters with an ellipsis and keep the full ID in the title', async () => {
      await setup()
      const code = screen.getByText('c7d20f4a…')
      expect(code).toHaveAttribute('title', CASE_ID)
    })

    it('should show the full ID when display is full', async () => {
      await setup({ display: 'full' })
      expect(screen.getByText(CASE_ID)).not.toHaveAttribute('title')
    })

    it('should not add an ellipsis to an ID that already fits', async () => {
      await setup({ value: 'abc123' })
      expect(screen.getByText('abc123')).toBeInTheDocument()
    })
  })

  describe('copy', () => {
    it('should name the button after the ID label', async () => {
      await setup()
      expect(screen.getByRole('button', { name: 'Copy case ID' })).toBeInTheDocument()
    })

    it('should copy the full ID and show a toast', async () => {
      const { user } = await setup()
      await user.click(screen.getByRole('button', { name: 'Copy case ID' }))
      await expect(navigator.clipboard.readText()).resolves.toBe(CASE_ID)
      expect(await screen.findByText('Copied')).toBeInTheDocument()
      expect(screen.getByText('Case ID copied.')).toBeInTheDocument()
    })

    it('should show a failure toast when the clipboard rejects the write', async () => {
      const { user } = await setup()
      vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('denied'))
      await user.click(screen.getByRole('button', { name: 'Copy case ID' }))
      expect(await screen.findByText('Couldn’t copy')).toBeInTheDocument()
    })
  })
})
