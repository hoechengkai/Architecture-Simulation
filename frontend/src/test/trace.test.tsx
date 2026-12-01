import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createSeedArchitecture } from '../domain/architecture'
import { buildCanvasModel } from '../domain/simulation/canvasModel'
import { bowedPath, floatingEndpoints, handleBezierPath } from '../components/canvas/floatingEdge'
import { Position } from '@xyflow/react'
import { simulationReducer } from '../state'
import { TracePlayer } from '../components/TracePlayer'
import type { SimulationState, TraceStep } from '../types'

const steps: TraceStep[] = [
  { index: 0, id: 'step-0', source: 'node_internet', target: 'node_web_server', latencyMs: 14, packets: 32, status: 'success', description: 'Internet sends 32 packets to Web Server.' },
  { index: 1, id: 'step-1', source: 'node_web_server', target: 'node_database', latencyMs: 22, packets: 45, status: 'failed', description: 'Web Server sends 45 packets to Database.' },
]

function completed(index = 0): Extract<SimulationState, { phase: 'completed' }> {
  return { phase: 'completed', simulationId: 'sim-1', steps, currentIndex: index, snapshotVersion: 1, completedAt: 1 }
}

describe('trace canvas model', () => {
  it('keeps architecture edges and adds styled trace edges with source and target highlights', () => {
    const architecture = createSeedArchitecture()
    const model = buildCanvasModel({ architecture, simulation: completed(), showFullTrace: true })
    expect(model.edges).toHaveLength(architecture.edges.length + steps.length)
    expect(model.edges.at(-1)).toMatchObject({ id: 'sim_sim-1_1', type: 'simulation', data: { state: 'upcoming', step: 2, status: 'failed' } })
    expect(model.nodes.find((node) => node.id === 'node_internet')?.data.visual).toBe('source')
    expect(model.nodes.find((node) => node.id === 'node_web_server')?.data.visual).toBe('target')
    expect(model.nodes.find((node) => node.id === 'node_database')?.data.visual).toBe('default')
  })

  it('shows only the current trace edge when requested', () => {
    const model = buildCanvasModel({ architecture: createSeedArchitecture(), simulation: completed(1), showFullTrace: false })
    expect(model.edges.filter((edge) => edge.type === 'simulation')).toHaveLength(1)
    expect(model.edges.find((edge) => edge.type === 'simulation')).toMatchObject({ id: 'sim_sim-1_1', data: { state: 'current' } })
  })

  it('does not expose trace edges before completion', () => {
    const model = buildCanvasModel({ architecture: createSeedArchitecture(), simulation: { phase: 'polling', runId: 1, simulationId: 'sim-1', status: 'running', startedAt: 1, snapshotVersion: 1 }, showFullTrace: true })
    expect(model.edges).toEqual(createSeedArchitecture().edges)
  })
})

describe('floating trace edges', () => {
  it('curves architecture connections between the actual side-handle centers', () => {
    const path = handleBezierPath({ x: 272, y: 160 }, { x: 384, y: 220 }, Position.Right, Position.Left)
    expect(path).toMatch(/^M272,160 C.+384,220$/)
  })

  it('intersects node rectangles and bows opposite directions on reverse links', () => {
    const a = { x: 0, y: 0, width: 100, height: 50 }
    const b = { x: 200, y: 0, width: 100, height: 50 }
    expect(floatingEndpoints(a, b)).toEqual({ source: { x: 100, y: 25 }, target: { x: 200, y: 25 } })
    const forward = bowedPath({ x: 100, y: 25 }, { x: 200, y: 25 })
    const reverse = bowedPath({ x: 200, y: 25 }, { x: 100, y: 25 })
    expect(forward.path).toContain('Q 150,57')
    expect(reverse.path).toContain('Q 150,-7')
    expect(forward.label).toEqual({ x: 150, y: 81 })
    expect(reverse.label).toEqual({ x: 150, y: -31 })
  })
})

describe('trace player', () => {
  it('navigates with buttons, step dots, table rows, and keyboard arrows', () => {
    const dispatch = vi.fn()
    render(<TracePlayer state={completed()} nodes={createSeedArchitecture().nodes} dispatch={dispatch} />)

    expect(screen.getByText('Internet sends 32 packets to Web Server.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Collapse trace player' }))
    expect(screen.queryByText('Internet sends 32 packets to Web Server.')).not.toBeInTheDocument()
    expect(screen.getByText('Step 1 of 2')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Expand trace player' }))
    expect(screen.getByText('Internet sends 32 packets to Web Server.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next step 2' }))
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'step/next' })
    fireEvent.click(screen.getByRole('button', { name: 'Go to step 2' }))
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'step/set', index: 1 })

    fireEvent.click(screen.getByText('Step list'))
    expect(screen.getByRole('button', { name: /Step list/ })).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(screen.getByRole('row', { name: 'Go to step 2' }))
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'step/set', index: 1 })
    fireEvent.click(screen.getByRole('button', { name: /Step list/ }))
    expect(screen.getByRole('button', { name: /Step list/ })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('row', { name: 'Go to step 2' })).not.toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'step/next' })
    fireEvent.click(screen.getByRole('button', { name: 'End simulation' }))
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'trace/clear' })
  })
})

describe('trace navigation reducer', () => {
  it('clamps previous, next, and direct step selection to valid indices', () => {
    let state: SimulationState = completed()
    state = simulationReducer(state, { type: 'step/prev' })
    expect(state).toMatchObject({ phase: 'completed', currentIndex: 0 })
    state = simulationReducer(state, { type: 'step/next' })
    expect(state).toMatchObject({ phase: 'completed', currentIndex: 1 })
    state = simulationReducer(state, { type: 'step/next' })
    expect(state).toMatchObject({ phase: 'completed', currentIndex: 1 })
    state = simulationReducer(state, { type: 'step/set', index: 20 })
    expect(state).toMatchObject({ phase: 'completed', currentIndex: 1 })
  })
})
