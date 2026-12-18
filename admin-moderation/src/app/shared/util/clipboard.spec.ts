import userEvent from '@testing-library/user-event'
import { copyToClipboard } from './clipboard'

describe('copyToClipboard', () => {
  it('should write the text and report success', async () => {
    userEvent.setup()
    await expect(copyToClipboard('c7d20f4a-1e83')).resolves.toBe(true)
    await expect(navigator.clipboard.readText()).resolves.toBe('c7d20f4a-1e83')
  })

  it('should report failure when the browser rejects the write', async () => {
    userEvent.setup()
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('denied'))
    await expect(copyToClipboard('c7d20f4a-1e83')).resolves.toBe(false)
  })
})
