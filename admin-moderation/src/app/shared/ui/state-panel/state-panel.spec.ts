import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core'
import { render, screen } from '@testing-library/angular'
import userEvent from '@testing-library/user-event'
import { StatePanel } from './state-panel'
import { type StatePanelKind } from './state-panel.model'

type Case = { kind: StatePanelKind; title: string; detail: string; role: 'alert' | 'status' }

const CASES: readonly Case[] = [
  {
    kind: 'denied',
    title: 'Access denied',
    detail: 'Your account doesn’t have a moderation role. Ask a platform administrator.',
    role: 'status',
  },
  {
    kind: 'not-found',
    title: 'Not found or not reviewable',
    detail: 'Check the link or ID. Only published content can be reviewed.',
    role: 'status',
  },
  {
    kind: 'self-moderation',
    title: 'You can’t review this content',
    detail: 'Another staff member must handle this.',
    role: 'status',
  },
  {
    kind: 'network-error',
    title: 'Couldn’t reach the server',
    detail: 'Retrying is safe: nothing is applied twice.',
    role: 'alert',
  },
]

@Component({
  selector: 'am-state-panel-host',
  imports: [StatePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <am-state-panel [kind]="kind()" [title]="title()" [detail]="detail()">
      @if (withAction()) {
        <button type="button" (click)="retries.set(retries() + 1)">Retry</button>
      }
    </am-state-panel>
  `,
})
class StatePanelHost {
  readonly kind = input<StatePanelKind>('network-error')
  readonly title = input('Couldn’t reach the server')
  readonly detail = input<string>()
  readonly withAction = input(false)
  readonly retries = signal(0)
}

describe('StatePanel', () => {
  describe.each(CASES)('$kind', ({ kind, title, detail, role }) => {
    it(`should show the title as a heading and the detail inside a ${role} region`, async () => {
      await render(StatePanelHost, { inputs: { kind, title, detail } })
      const region = screen.getByRole(role)
      expect(region).toHaveTextContent(title)
      expect(screen.getByRole('heading', { level: 2, name: title })).toBeInTheDocument()
      expect(screen.getByText(detail)).toBeVisible()
    })
  })

  describe('action', () => {
    it('should render the projected action and react to it', async () => {
      const user = userEvent.setup()
      const view = await render(StatePanelHost, { inputs: { withAction: true } })
      await user.click(screen.getByRole('button', { name: 'Retry' }))
      expect(view.fixture.componentInstance.retries()).toBe(1)
    })

    it('should render no buttons when no action is given', async () => {
      await render(StatePanelHost)
      expect(screen.queryByRole('button')).toBeNull()
    })
  })

  describe('detail', () => {
    it('should omit the detail paragraph when there is none', async () => {
      await render(StatePanelHost)
      expect(screen.getByRole('alert').textContent?.trim()).toBe('Couldn’t reach the server')
    })
  })
})
