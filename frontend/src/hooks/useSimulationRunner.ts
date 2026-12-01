import { useCallback, useEffect, useRef } from 'react'
import { MAX_CONSECUTIVE_FAILURES, POLL_INTERVAL_MS, POLL_TIMEOUT_MS } from '../config'
import { pollSimulation } from '../api/poller'
import { startSimulation, toSimulationError } from '../api/simulationApi'
import { toSimulateRequest } from '../domain/simulation/request'
import { toTraceSteps } from '../domain/simulation/trace'
import { copy } from '../copy'
import type { Architecture, SimulationState } from '../types'
import { useSimulation } from '../state'

export function useSimulationRunner() {
  const { state, dispatch } = useSimulation()
  const runSequence = useRef(0)
  const controllerRef = useRef<AbortController | null>(null)
  const lastArchitecture = useRef<Architecture | null>(null)

  const run = useCallback(async (architecture: Architecture) => {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    const runId = ++runSequence.current
    const startedAt = Date.now()
    const snapshotVersion = architecture.version
    lastArchitecture.current = architecture
    dispatch({ type: 'run/submitting', runId, startedAt, snapshotVersion })

    if (architecture.nodes.length < 2) {
      dispatch({ type: 'run/failed', error: { kind: 'badRequest', message: copy.simulation.noNodes, retryable: false } })
      return
    }

    const isCurrentRun = () => runSequence.current === runId && !controller.signal.aborted
    try {
      const submitted = await startSimulation(toSimulateRequest(architecture.nodes, architecture.edges), controller.signal)
      if (!isCurrentRun()) return
      if (submitted.status === 'completed') {
        dispatch({ type: 'run/completed', runId, simulationId: submitted.simulation_id, steps: toTraceSteps(submitted, architecture.nodes), snapshotVersion })
        return
      }
      dispatch({ type: 'run/polling', runId, simulationId: submitted.simulation_id, status: submitted.status, startedAt, snapshotVersion })
      const completed = await pollSimulation(submitted.simulation_id, {
        intervalMs: POLL_INTERVAL_MS,
        timeoutMs: POLL_TIMEOUT_MS,
        maxConsecutiveFailures: MAX_CONSECUTIVE_FAILURES,
        signal: controller.signal,
        onStatus: (status) => {
          if (isCurrentRun()) dispatch({ type: 'run/polling', runId, simulationId: submitted.simulation_id, status, startedAt, snapshotVersion })
        },
      })
      if (!isCurrentRun()) return
      dispatch({ type: 'run/completed', runId, simulationId: completed.simulation_id, steps: toTraceSteps(completed, architecture.nodes), snapshotVersion })
    } catch (error) {
      if (!isCurrentRun()) return
      dispatch({ type: 'run/failed', error: toSimulationError(error) })
    }
  }, [dispatch])

  const cancel = useCallback(() => {
    runSequence.current += 1
    controllerRef.current?.abort()
    controllerRef.current = null
    dispatch({ type: 'run/cancelled' })
  }, [dispatch])

  const clear = useCallback(() => {
    runSequence.current += 1
    controllerRef.current?.abort()
    controllerRef.current = null
    dispatch({ type: 'trace/clear' })
  }, [dispatch])

  const invalidate = useCallback(() => {
    runSequence.current += 1
    controllerRef.current?.abort()
    controllerRef.current = null
    dispatch({ type: 'trace/invalidated', reason: 'removed' })
  }, [dispatch])

  const retry = useCallback(() => {
    if (lastArchitecture.current) void run(lastArchitecture.current)
  }, [run])

  useEffect(() => () => {
    runSequence.current += 1
    controllerRef.current?.abort()
  }, [])

  return { state: state as SimulationState, run, cancel, clear, invalidate, retry }
}
