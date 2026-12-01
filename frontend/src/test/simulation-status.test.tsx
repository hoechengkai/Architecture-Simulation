import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SimulationStatus } from '../components/SimulationStatus'
import type { SimulationState } from '../types'

describe('simulation status UI', () => {
  it('advances the progress bar with the expected run time', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
    const state: SimulationState = { phase: 'polling', runId: 1, simulationId: 'sim-1', status: 'running', startedAt: Date.now(), snapshotVersion: 1 }
    render(<SimulationStatus state={state} onCancel={() => undefined} onRetry={() => undefined} />)
    const progress = screen.getByRole('progressbar')
    expect(progress).toHaveAttribute('aria-valuenow', '0')
    act(() => vi.advanceTimersByTime(8000))
    expect(progress).toHaveAttribute('aria-valuenow', '51')
    vi.useRealTimers()
  })

  it('shows progress stages and cancels an active run', () => {
    const onCancel = vi.fn()
    const state: SimulationState = { phase: 'polling', runId: 1, simulationId: 'sim-1', status: 'queued', startedAt: 0, snapshotVersion: 1 }
    render(<SimulationStatus state={state} onCancel={onCancel} onRetry={() => undefined} />)
    expect(screen.getByText('Simulation queued')).toBeInTheDocument()
    expect(screen.getByText('This usually takes about 15 seconds.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel simulation' }))
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it('offers retry for retryable errors', () => {
    const onRetry = vi.fn()
    const state: SimulationState = { phase: 'failed', error: { kind: 'notFound', message: 'The service no longer has this simulation. It may have restarted.', retryable: true } }
    render(<SimulationStatus state={state} onCancel={() => undefined} onRetry={onRetry} />)
    fireEvent.click(screen.getByRole('button', { name: 'Retry simulation' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('shows the empty trace message and removed-node notice', () => {
    const state: SimulationState = { phase: 'completed', simulationId: 'sim-1', steps: [], currentIndex: 0, snapshotVersion: 1, completedAt: 2 }
    const { rerender } = render(<SimulationStatus state={state} onCancel={() => undefined} onRetry={() => undefined} />)
    expect(screen.getByText('The simulation finished with no trace. Add at least two nodes.')).toBeInTheDocument()
    rerender(<SimulationStatus state={{ phase: 'invalidated', reason: 'removed' }} onCancel={() => undefined} onRetry={() => undefined} />)
    expect(screen.getByText('The trace refers to a node that was removed. Run the simulation again.')).toBeInTheDocument()
  })
})
