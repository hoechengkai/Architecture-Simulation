import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AppProvider } from '../state'
import { ChatPanel } from '../components/ChatPanel'
import { ArchitectureCanvas } from '../components/canvas/ArchitectureCanvas'

function renderWorkspace() {
  return render(
    <AppProvider>
      <div className="grid h-[800px] w-[1200px] grid-cols-[352px_1fr]">
        <ChatPanel mobileVisible tabletDrawerOpen={false} desktopCommandsOpen onClose={() => undefined} onToggleDesktopCommands={() => undefined} onSimulate={() => undefined} onClearSimulation={() => undefined} />
        <ArchitectureCanvas />
      </div>
    </AppProvider>,
  )
}

describe('chat and architecture canvas', () => {
  it('updates the shared architecture and shows outcomes for node and edge commands', async () => {
    const user = userEvent.setup()
    renderWorkspace()
    const input = screen.getByRole('textbox', { name: 'Command' })
    const canvas = screen.getByRole('region', { name: 'Architecture canvas' })

    expect(canvas.querySelector('[data-testid="rf__node-node_internet"]')).toBeInTheDocument()
    await user.type(input, 'add node Cache')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Added node Cache.')).toBeInTheDocument()
    expect(canvas.querySelector('[aria-label="Cache, Cache"]')).toBeInTheDocument()

    await user.type(input, 'connect Web Server to Cache')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Connected Web Server to Cache.')).toBeInTheDocument()

    await user.type(input, 'disconnect Web Server from Cache')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Disconnected Web Server from Cache.')).toBeInTheDocument()

    await user.type(input, 'remove node Cache')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Removed Cache.')).toBeInTheDocument()
    expect(canvas.querySelector('[aria-label="Cache, Cache"]')).not.toBeInTheDocument()
  })

  it('keeps successful lines when a later line fails and offers a correction', async () => {
    const user = userEvent.setup()
    renderWorkspace()
    const input = screen.getByRole('textbox', { name: 'Command' })
    fireEvent.change(input, { target: { value: 'add node Cache\nremove node Missing\nconnect Web Server to Cache' } })
    await user.click(screen.getByRole('button', { name: 'Submit command' }))

    expect(await screen.findByText('Added node Cache.')).toBeInTheDocument()
    expect(screen.getByText('No node named Missing.')).toBeInTheDocument()
    expect(screen.getByText('Connected Web Server to Cache.')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Architecture canvas' })).toHaveTextContent('Cache')
  })

  it('puts a clicked suggestion into the command field', async () => {
    const user = userEvent.setup()
    renderWorkspace()
    const input = screen.getByRole('textbox', { name: 'Command' })
    await user.type(input, 'remove node Databse')
    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('button', { name: 'Database' }))
    expect(input).toHaveValue('remove node Database')
  })

  it('keeps example chips as input suggestions', async () => {
    const user = userEvent.setup()
    renderWorkspace()
    const examples = screen.getByText('Try an example').closest('details')
    expect(examples).not.toHaveAttribute('open')
    await user.click(screen.getByText('Try an example'))
    await user.click(screen.getByRole('button', { name: 'add node Cache' }))
    expect(screen.getByRole('textbox', { name: 'Command' })).toHaveValue('add node Cache')
  })

  it('places the send button inside the auto-growing command field', () => {
    renderWorkspace()
    const input = screen.getByRole('textbox', { name: 'Command' })
    const send = screen.getByRole('button', { name: 'Submit command' })
    expect(input.parentElement).toBe(send.parentElement)
    expect(input).toHaveClass('resize-none')
  })

  it('recalls the last command with the Up arrow', async () => {
    const user = userEvent.setup()
    renderWorkspace()
    const input = screen.getByRole('textbox', { name: 'Command' })
    await user.type(input, 'add node Queue')
    await user.keyboard('{Enter}')
    await user.type(input, 'remove')
    await user.keyboard('{ArrowUp}')
    expect(input).toHaveValue('add node Queue')
  })

  it('keeps focus on the input and flags invalid commands', async () => {
    const user = userEvent.setup()
    renderWorkspace()
    const input = screen.getByRole('textbox', { name: 'Command' })
    await user.type(input, 'remove node Missing')
    await user.keyboard('{Enter}')
    expect(input).toHaveFocus()
    expect(input.parentElement?.className).toContain('border-danger')
    expect(await screen.findByText('No node named Missing.')).toBeInTheDocument()
  })
})
