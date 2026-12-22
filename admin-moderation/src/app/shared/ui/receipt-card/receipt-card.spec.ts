import { ChangeDetectionStrategy, Component } from '@angular/core'
import { HlmToaster } from '@spartan-ng/helm/sonner'
import { render, screen, within } from '@testing-library/angular'
import userEvent from '@testing-library/user-event'
import { ReceiptCard } from './receipt-card'
import { formatReceiptDetails, type ReceiptRow } from './receipt-card.model'

const CASE_ID = 'c7d20f4a-1e83-4b96-a2c5-90e1f3b7d6a8'
const ROOT_ID = '3e8b5d71-0c24-4f9a-b1e6-d27a48c09f35'
const TITLE = 'Lineage blocked · 48 tests'
const NOTE = 'Save this ID: it is the only way to resolve the case later.'

const ROWS: readonly ReceiptRow[] = [
  { label: 'Case ID', value: CASE_ID, isId: true, note: NOTE },
  { label: 'Affected tests', value: 48 },
  { label: 'Root lineage', value: ROOT_ID, isId: true, idLabel: 'Lineage ID' },
  { label: 'Scope revision', value: 17 },
]

@Component({
  selector: 'am-receipt-card-host',
  imports: [ReceiptCard, HlmToaster],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <am-receipt-card [title]="title" [rows]="rows">
      <button type="button">Back to test review</button>
    </am-receipt-card>
    <hlm-toaster />
  `,
})
class ReceiptCardHost {
  protected readonly title = TITLE
  protected readonly rows = ROWS
}

describe('ReceiptCard', () => {
  async function setup() {
    const user = userEvent.setup()
    const view = await render(ReceiptCardHost)
    return { user, ...view }
  }

  describe('content', () => {
    it('should announce the title as a status', async () => {
      await setup()
      expect(screen.getByRole('status')).toHaveTextContent(TITLE)
      expect(screen.getByRole('heading', { name: TITLE })).toBeInTheDocument()
    })

    it('should render every row as a term and its value', async () => {
      await setup()
      const terms = screen.getAllByRole('term').map((term) => term.textContent?.trim())
      expect(terms).toEqual(['Case ID', 'Affected tests', 'Root lineage', 'Scope revision'])
      const values = screen.getAllByRole('definition')
      expect(values[1]).toHaveTextContent('48')
      expect(values[3]).toHaveTextContent('17')
    })

    it('should show IDs in full with a copy button and the note under the value', async () => {
      await setup()
      const [caseValue, , rootValue] = screen.getAllByRole('definition')
      expect(within(caseValue).getByText(CASE_ID)).toBeInTheDocument()
      expect(within(caseValue).getByText(NOTE)).toBeInTheDocument()
      expect(within(caseValue).getByRole('button', { name: 'Copy case ID' })).toBeInTheDocument()
      expect(within(rootValue).getByRole('button', { name: 'Copy lineage ID' })).toBeInTheDocument()
    })

    it('should put projected actions before Copy details', async () => {
      await setup()
      const labels = screen
        .getAllByRole('button')
        .filter((button) => !button.getAttribute('aria-label'))
        .map((button) => button.textContent?.trim())
      expect(labels).toEqual(['Back to test review', 'Copy details'])
    })
  })

  describe('copy details', () => {
    it('should copy the title and every row and show a toast', async () => {
      const { user } = await setup()
      await user.click(screen.getByRole('button', { name: 'Copy details' }))
      await expect(navigator.clipboard.readText()).resolves.toBe(
        [
          TITLE,
          `Case ID: ${CASE_ID}`,
          'Affected tests: 48',
          `Root lineage: ${ROOT_ID}`,
          'Scope revision: 17',
        ].join('\n')
      )
      expect(await screen.findByText('Copied')).toBeInTheDocument()
    })

    it('should copy a single ID from its row', async () => {
      const { user } = await setup()
      await user.click(screen.getByRole('button', { name: 'Copy lineage ID' }))
      await expect(navigator.clipboard.readText()).resolves.toBe(ROOT_ID)
      expect(await screen.findByText('Lineage ID copied.')).toBeInTheDocument()
    })
  })

  describe('tag', () => {
    it('should put the tag before the value in the copied details', () => {
      expect(
        formatReceiptDetails('Deleted 4 tests and 312 attempts', [
          { label: 'Target', value: ROOT_ID, isId: true, tag: 'Topic' },
        ])
      ).toBe(['Deleted 4 tests and 312 attempts', `Target: Topic ${ROOT_ID}`].join('\n'))
    })
  })

  describe('tone', () => {
    it('should show a neutral title without the success colour', async () => {
      await render(ReceiptCard, {
        inputs: {
          title: 'No change: the user already has this role.',
          rows: [{ label: 'Role', value: 'Senior moderator', isBadge: true }],
          tone: 'neutral',
        },
      })
      const heading = screen.getByRole('heading', {
        name: 'No change: the user already has this role.',
      })
      expect(heading).toHaveClass('data-neutral:text-foreground')
      expect(heading).toHaveAttribute('data-neutral', 'true')
    })
  })
})
