import { ApiError, getSimulation } from './simulationApi'
import { SimulationResponseError } from './errors'
import type { SimulationDto } from '../types'

export async function sleep(ms: number, signal: AbortSignal): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const cleanup = () => signal.removeEventListener('abort', onAbort)
    const timer = setTimeout(() => { cleanup(); resolve() }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      cleanup()
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

export async function pollSimulation(id: string, opts: {
  intervalMs: number
  timeoutMs: number
  maxConsecutiveFailures: number
  signal: AbortSignal
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>
  now?: () => number
  onStatus: (status: 'queued' | 'running') => void
}): Promise<SimulationDto> {
  const started = (opts.now ?? Date.now)()
  const wait = opts.sleep ?? sleep
  let failures = 0
  while ((opts.now ?? Date.now)() - started < opts.timeoutMs) {
    try {
      const dto = await getSimulation(id, opts.signal)
      failures = 0
      if (dto.status === 'completed') return dto
      opts.onStatus(dto.status)
      await wait(opts.intervalMs, opts.signal)
    } catch (error) {
      if (opts.signal.aborted) throw error
      if (error instanceof SimulationResponseError) throw error
      if (error instanceof ApiError && error.status !== undefined && error.status < 500) throw error
      failures += 1
      if (failures >= opts.maxConsecutiveFailures) throw error
      await wait(opts.intervalMs * failures, opts.signal)
    }
  }
  throw new Error('Simulation timed out')
}
