import { REQUEST_TIMEOUT_MS, apiBase } from '../config'
import type { SimulateRequestDto, SimulationError } from '../types'
import { parseSimulationResponse } from '../domain/simulation/trace'
import { SimulationResponseError } from './errors'
import { copy } from '../copy'

export class ApiError extends Error {
  status?: number
  detail?: unknown
  network: boolean

  constructor(
    message: string,
    status?: number,
    detail?: unknown,
    network = false,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
    this.network = network
  }
}

function combineSignals(signal?: AbortSignal): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController()
  const onAbort = () => controller.abort(signal?.reason)
  if (signal?.aborted) onAbort()
  else signal?.addEventListener('abort', onAbort, { once: true })
  const timeout = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), REQUEST_TIMEOUT_MS)
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timeout)
      signal?.removeEventListener('abort', onAbort)
    },
  }
}

async function responseDetail(response: Response): Promise<unknown> {
  const text = await response.text().catch(() => '')
  if (!text) return undefined
  try {
    const body = JSON.parse(text) as { detail?: unknown }
    return body.detail ?? body
  } catch {
    return text
  }
}

function detailMessage(detail: unknown): string | undefined {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail.map((item) => {
      if (item && typeof item === 'object' && 'msg' in item && typeof item.msg === 'string') return item.msg
      return undefined
    }).filter(Boolean).join(' ')
  }
  return undefined
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const combined = combineSignals(init?.signal ?? undefined)
  try {
    let response: Response
    try {
      response = await fetch(`${apiBase}${path}`, { ...init, signal: combined.signal })
    } catch (error) {
      if (init?.signal?.aborted) throw error
      throw new ApiError(copy.simulation.errors.serviceUnavailable, undefined, undefined, true)
    }
    if (!response.ok) {
      const detail = await responseDetail(response)
      throw new ApiError(detailMessage(detail) ?? copy.simulation.errors.serverError, response.status, detail)
    }
    try {
      return await response.json() as T
    } catch {
      throw new SimulationResponseError()
    }
  } finally {
    combined.cleanup()
  }
}

export function getHealth(signal?: AbortSignal) {
  return request<{ status: 'ok' }>('/health', { signal })
}

export async function startSimulation(req: SimulateRequestDto, signal?: AbortSignal) {
  const value = await request<unknown>('/simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
    signal,
  })
  return parseSimulationResponse(value)
}

export async function getSimulation(id: string, signal?: AbortSignal) {
  const value = await request<unknown>(`/simulate/${encodeURIComponent(id)}`, { signal })
  return parseSimulationResponse(value)
}

export function toSimulationError(error: unknown): SimulationError {
  if (error instanceof SimulationResponseError) return { kind: 'badResponse', message: copy.simulation.errors.badResponse, retryable: true }
  if (error instanceof ApiError) {
    if (error.status === 404) return { kind: 'notFound', message: copy.simulation.errors.notFound, retryable: true }
    if (error.status === 400 || error.status === 422) return { kind: 'badRequest', message: detailMessage(error.detail) ?? error.message, retryable: false }
    if (error.status && error.status >= 500) return { kind: 'serverError', message: copy.simulation.errors.serverError, retryable: true }
    return { kind: 'serviceUnreachable', message: error.message, retryable: true }
  }
  if (error instanceof Error && error.message === 'Simulation timed out') return { kind: 'timeout', message: copy.simulation.errors.timeout, retryable: true }
  return { kind: 'serviceUnreachable', message: copy.simulation.errors.serviceUnavailable, retryable: true }
}
