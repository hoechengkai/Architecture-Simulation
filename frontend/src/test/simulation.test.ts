import { describe, expect, it, vi } from 'vitest'
import { pollSimulation } from '../api/poller'
import { ApiError, toSimulationError } from '../api/simulationApi'
import { parseSimulationResponse } from '../domain/simulation/trace'
import { simulationReducer } from '../state'
import type { SimulationState } from '../types'

const completed = {
  simulation_id: 'sim-1',
  status: 'completed',
  edges: [{ source: 'node_a', target: 'node_b', latency_ms: 12, packets: 20, status: 'success' }],
}

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('simulation response validation', () => {
  it('accepts valid progress and completed responses', () => {
    expect(parseSimulationResponse({ simulation_id: 'sim-1', status: 'queued' })).toMatchObject({ status: 'queued', edges: null })
    expect(parseSimulationResponse(completed)).toMatchObject({ status: 'completed', edges: [{ latency_ms: 12 }] })
  })

  it.each([
    null,
    { simulation_id: 'sim-1', status: 'unknown' },
    { simulation_id: 'sim-1', status: 'completed', edges: null },
    { simulation_id: 'sim-1', status: 'completed', edges: [{ source: 'a', target: 'b' }] },
  ])('rejects malformed response %j', (value) => {
    expect(() => parseSimulationResponse(value)).toThrow()
  })

  it('maps client errors to the server detail', () => {
    expect(toSimulationError(new ApiError('Rejected', 422, [{ msg: 'nodes are required' }]))).toMatchObject({ kind: 'badRequest', message: 'nodes are required', retryable: false })
  })

  it.each([
    [new TypeError('network'), 'serviceUnreachable'],
    [new ApiError('Rejected', 400, 'bad input'), 'badRequest'],
    [new ApiError('Missing', 404), 'notFound'],
    [new ApiError('Server', 503), 'serverError'],
  ] as const)('maps failures to %s', (error, kind) => {
    expect(toSimulationError(error).kind).toBe(kind)
  })
})

describe('simulation polling', () => {
  it('reports progress and resolves a completed result', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ simulation_id: 'sim-1', status: 'queued' }))
      .mockResolvedValueOnce(response({ simulation_id: 'sim-1', status: 'running' }))
      .mockResolvedValueOnce(response(completed))
    vi.stubGlobal('fetch', fetchMock)
    const statuses: string[] = []
    const waits: number[] = []
    const result = await pollSimulation('sim-1', {
      intervalMs: 1000,
      timeoutMs: 45000,
      maxConsecutiveFailures: 3,
      signal: new AbortController().signal,
      sleep: async (ms) => { waits.push(ms) },
      onStatus: (status) => statuses.push(status),
    })
    expect(statuses).toEqual(['queued', 'running'])
    expect(waits).toEqual([1000, 1000])
    expect(result.edges).toHaveLength(1)
    vi.unstubAllGlobals()
  })

  it('backs off after transient service errors and stops after the limit', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ detail: 'temporary' }, 503))
      .mockResolvedValueOnce(response({ detail: 'temporary' }, 503))
      .mockResolvedValueOnce(response(completed))
    vi.stubGlobal('fetch', fetchMock)
    const waits: number[] = []
    const result = await pollSimulation('sim-1', {
      intervalMs: 1000,
      timeoutMs: 45000,
      maxConsecutiveFailures: 3,
      signal: new AbortController().signal,
      sleep: async (ms) => { waits.push(ms) },
      onStatus: () => undefined,
    })
    expect(waits).toEqual([1000, 2000])
    expect(result.status).toBe('completed')
    vi.unstubAllGlobals()
  })

  it('does not retry a missing simulation', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ detail: 'Simulation not found.' }, 404))
    vi.stubGlobal('fetch', fetchMock)
    await expect(pollSimulation('gone', {
      intervalMs: 1000,
      timeoutMs: 45000,
      maxConsecutiveFailures: 3,
      signal: new AbortController().signal,
      sleep: async () => undefined,
      onStatus: () => undefined,
    })).rejects.toMatchObject({ status: 404 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })

  it('stops after three consecutive server failures', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ detail: 'temporary' }, 503))
    vi.stubGlobal('fetch', fetchMock)
    const waits: number[] = []
    await expect(pollSimulation('sim-1', {
      intervalMs: 1000,
      timeoutMs: 45000,
      maxConsecutiveFailures: 3,
      signal: new AbortController().signal,
      sleep: async (ms) => { waits.push(ms) },
      onStatus: () => undefined,
    })).rejects.toMatchObject({ status: 503 })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(waits).toEqual([1000, 2000])
    vi.unstubAllGlobals()
  })

  it('times out at its configured poll ceiling', async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(response({ simulation_id: 'sim-1', status: 'running' })))
    vi.stubGlobal('fetch', fetchMock)
    let now = 0
    await expect(pollSimulation('sim-1', {
      intervalMs: 1000,
      timeoutMs: 1500,
      maxConsecutiveFailures: 3,
      signal: new AbortController().signal,
      sleep: async (ms) => { now += ms },
      now: () => now,
      onStatus: () => undefined,
    })).rejects.toThrow('Simulation timed out')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    vi.unstubAllGlobals()
  })

  it('stops when aborted during the polling wait', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ simulation_id: 'sim-1', status: 'queued' }))
    vi.stubGlobal('fetch', fetchMock)
    const controller = new AbortController()
    const waiting = pollSimulation('sim-1', {
      intervalMs: 1000,
      timeoutMs: 45000,
      maxConsecutiveFailures: 3,
      signal: controller.signal,
      sleep: (_ms, signal) => new Promise((_resolve, reject) => {
        if (signal.aborted) reject(new DOMException('Aborted', 'AbortError'))
        else signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true })
      }),
      onStatus: () => controller.abort(),
    })
    await expect(waiting).rejects.toThrow('Aborted')
    vi.unstubAllGlobals()
  })
})

describe('simulation reducer', () => {
  it('moves through submitting, polling, completed and failed states', () => {
    let state: SimulationState = { phase: 'idle' }
    state = simulationReducer(state, { type: 'run/submitting', runId: 1, startedAt: 100, snapshotVersion: 4 })
    expect(state).toMatchObject({ phase: 'submitting', startedAt: 100 })
    state = simulationReducer(state, { type: 'run/polling', runId: 1, simulationId: 'sim-1', status: 'running', startedAt: 100, snapshotVersion: 4 })
    expect(state).toMatchObject({ phase: 'polling', status: 'running' })
    state = simulationReducer(state, { type: 'run/completed', runId: 1, simulationId: 'sim-1', steps: [], snapshotVersion: 4 })
    expect(state).toMatchObject({ phase: 'completed', currentIndex: 0, snapshotVersion: 4 })
    state = simulationReducer(state, { type: 'run/failed', error: { kind: 'timeout', message: 'timeout', retryable: true } })
    expect(state).toMatchObject({ phase: 'failed', error: { kind: 'timeout' } })
    expect(simulationReducer(state, { type: 'run/cancelled' })).toEqual({ phase: 'idle' })
  })
})
