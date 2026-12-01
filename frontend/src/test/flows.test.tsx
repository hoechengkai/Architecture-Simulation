import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../App'

const completed = {
  simulation_id: 'flow-sim',
  status: 'completed',
  edges: [
    { source: 'node_internet', target: 'node_web_server', latency_ms: 12, packets: 24, status: 'success' },
    { source: 'node_web_server', target: 'node_database', latency_ms: 18, packets: 40, status: 'success' },
  ],
}

vi.mock('../api/poller', () => ({
  pollSimulation: vi.fn(async (_id: string, options: { onStatus: (status: 'queued' | 'running') => void }) => {
    options.onStatus('queued')
    options.onStatus('running')
    return completed
  }),
}))

function installOnlineService() {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith('/health')) return Response.json({ status: 'ok' })
    if (url.endsWith('/simulate') && init?.method === 'POST') return Response.json({ simulation_id: 'flow-sim', status: 'queued', edges: null }, { status: 202 })
    return Response.json({ detail: 'not found' }, { status: 404 })
  }))
}

afterEach(() => vi.unstubAllGlobals())

describe('application simulation flow', () => {
  it('shows command formats and marks replaceable inputs as code', async () => {
    installOnlineService()
    const user = userEvent.setup()
    render(<App />)
    const input = screen.getByRole('textbox', { name: 'Command' })
    await user.type(input, 'help')
    await user.keyboard('{Enter}')

    expect(await screen.findByRole('heading', { name: 'Architecture commands' })).toBeInTheDocument()
    expect(screen.getByText('add node <name>', { selector: 'code' })).toBeInTheDocument()
    expect(screen.getByText('connect <source> to <target>', { selector: 'code' })).toBeInTheDocument()
    expect(screen.getByText('undo', { selector: 'code' })).toBeInTheDocument()
    expect(screen.getByText(/Put quotes around names that contain spaces/)).toBeInTheDocument()
  })

  it('undoes a removed node and redoes the removal from command input', async () => {
    installOnlineService()
    const user = userEvent.setup()
    render(<App />)
    const input = screen.getByRole('textbox', { name: 'Command' })
    const canvas = screen.getByRole('region', { name: 'Architecture canvas' })

    await user.type(input, 'remove node Database')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Removed Database and 1 connection.')).toBeInTheDocument()
    await waitFor(() => expect(canvas.querySelector('[data-testid="rf__node-node_database"]')).not.toBeInTheDocument())

    await user.type(input, 'undo')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Undid the last command.')).toBeInTheDocument()
    await waitFor(() => expect(canvas.querySelector('[data-testid="rf__node-node_database"]')).toBeInTheDocument())

    await user.type(input, 'redo')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Redid the last command.')).toBeInTheDocument()
    await waitFor(() => expect(canvas.querySelector('[data-testid="rf__node-node_database"]')).not.toBeInTheDocument())
  })

  it('clears command history without changing architecture or undo history', async () => {
    installOnlineService()
    const user = userEvent.setup()
    render(<App />)
    const input = screen.getByRole('textbox', { name: 'Command' })
    const canvas = screen.getByRole('region', { name: 'Architecture canvas' })
    await user.type(input, 'add node Cache')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Added node Cache.')).toBeInTheDocument()

    await user.type(input, 'clear history')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Cleared previous command history.')).toBeInTheDocument()
    expect(screen.queryByText('Added node Cache.')).not.toBeInTheDocument()
    expect(canvas.querySelector('[data-testid^="rf__node-node_"]')).toBeInTheDocument()
    expect(canvas.querySelector('[aria-label="Cache, Cache"]')).toBeInTheDocument()

    await user.type(input, 'undo')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Undid the last command.')).toBeInTheDocument()
    await waitFor(() => expect(canvas.querySelector('[aria-label="Cache, Cache"]')).not.toBeInTheDocument())
  })

  it('clears all nodes with the clear nodes command', async () => {
    installOnlineService()
    const user = userEvent.setup()
    render(<App />)
    const input = screen.getByRole('textbox', { name: 'Command' })
    const canvas = screen.getByRole('region', { name: 'Architecture canvas' })
    await user.type(input, 'clear nodes')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Cleared the architecture.')).toBeInTheDocument()
    await waitFor(() => expect(canvas.querySelector('[data-testid^="rf__node-node_"]')).not.toBeInTheDocument())

    await user.type(input, 'undo')
    await user.keyboard('{Enter}')
    await waitFor(() => expect(canvas.querySelector('[data-testid="rf__node-node_database"]')).toBeInTheDocument())
  })

  it('lets the desktop commands panel minimize and reopen', async () => {
    installOnlineService()
    render(<App />)
    const toggle = screen.getByTestId('commands-panel-toggle')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(toggle)
    expect(screen.getByTestId('commands-panel-toggle')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('region', { name: 'Architecture workspace' })).toHaveStyle({ '--commands-width': '3rem' })
    expect(screen.getByRole('region', { name: 'Architecture canvas' })).toBeInTheDocument()
    await userEvent.click(screen.getByTestId('commands-panel-toggle'))
    expect(screen.getByTestId('commands-panel-toggle')).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('region', { name: 'Architecture workspace' })).toHaveStyle({ '--commands-width': 'clamp(18rem,25vw,22rem)' })
  })

  it('runs, steps through a trace, and marks a changed architecture as stale', async () => {
    installOnlineService()
    const user = userEvent.setup()
    render(<App />)
    const run = await screen.findByRole('button', { name: 'Run simulation' })
    await waitFor(() => expect(run).toBeEnabled())
    await user.click(run)

    expect(await screen.findByText('Step 1 of 2')).toBeInTheDocument()
    const description = await screen.findByText(/Internet sends 24 packets to Web Server/)
    expect(description).toBeInTheDocument()
    expect(description.textContent).not.toMatch(/^Step \d+ of \d+/)
    expect(screen.getAllByText('Step 1 of 2')).toHaveLength(1)
    const canvas = screen.getByRole('region', { name: 'Architecture canvas' })
    const player = screen.getByRole('complementary', { name: 'Trace player' })
    expect(canvas.contains(player)).toBe(true)
    expect(canvas.querySelector('.absolute.left-3.top-3')).toBeInTheDocument()
    expect(canvas.querySelector('[data-testid="rf__controls"]')).toHaveClass('!bottom-4', '!right-4')
    expect(screen.getByRole('button', { name: 'Fit canvas' }).querySelector('svg')).toHaveClass('lucide-focus')
    expect(screen.getByRole('button', { name: 'Enter fullscreen' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Next step 2' }))
    expect(await screen.findByText(/Web Server sends 40 packets to Database/)).toBeInTheDocument()

    await user.type(screen.getByRole('textbox', { name: 'Command' }), 'add node Cache')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('The architecture changed after this run. Run again to refresh the trace.')).toBeInTheDocument()
  })

  it('clears a trace when a referenced node is removed', async () => {
    installOnlineService()
    const user = userEvent.setup()
    render(<App />)
    const run = await screen.findByRole('button', { name: 'Run simulation' })
    await waitFor(() => expect(run).toBeEnabled())
    await user.click(run)
    await screen.findByText('Step 1 of 2')
    await user.type(screen.getByRole('textbox', { name: 'Command' }), 'remove node Internet')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('The trace refers to a node that was removed. Run the simulation again.')).toBeInTheDocument()
    expect(screen.queryByText('Step 1 of 2')).not.toBeInTheDocument()
  })

  it('disables Run while the service is offline', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    render(<App />)
    expect(await screen.findByText('Service offline')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeDisabled()
  })

  it('uses exactly one service-status indicator class for each status', async () => {
    installOnlineService()
    render(<App />)
    const status = await screen.findByText('Service online')
    const indicator = status.parentElement?.querySelector('span')
    expect(indicator?.className).toContain('bg-success')
    expect(indicator?.className).not.toContain('bg-text-muted')
  })

  it('renders the seeded architecture in the canvas', async () => {
    installOnlineService()
    render(<App />)
    const canvas = screen.getByRole('region', { name: 'Architecture canvas' })
    await waitFor(() => expect(canvas.querySelector('[data-testid="rf__node-node_internet"]')).toBeInTheDocument())
    expect(canvas.querySelector('[data-testid="rf__node-node_web_server"]')).toBeInTheDocument()
    expect(canvas.querySelector('[data-testid="rf__node-node_database"]')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enter fullscreen' })).toBeInTheDocument()
  })

  it('switches the narrow viewport panel and clears a trace on clear', async () => {
    installOnlineService()
    const user = userEvent.setup()
    render(<App />)
    const run = await screen.findByRole('button', { name: 'Run simulation' })
    await waitFor(() => expect(run).toBeEnabled())
    await user.click(run)
    expect(await screen.findByText('Step 1 of 2')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Chat' }))
    expect(screen.getByRole('tab', { name: 'Chat' })).toHaveAttribute('aria-selected', 'true')
    await user.click(screen.getByRole('tab', { name: 'Canvas' }))
    expect(screen.getByRole('tab', { name: 'Canvas' })).toHaveAttribute('aria-selected', 'true')

    await user.type(screen.getByRole('textbox', { name: 'Command' }), 'clear nodes')
    await user.keyboard('{Enter}')
    await waitFor(() => expect(screen.queryByText('Step 1 of 2')).not.toBeInTheDocument())
    expect(screen.queryByText('The trace refers to a node that was removed. Run the simulation again.')).not.toBeInTheDocument()
  })
})
