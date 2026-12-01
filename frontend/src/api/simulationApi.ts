import { apiBase } from '../config'
import type { SimulationDto, SimulateRequestDto, SimulationError } from '../types'

export class ApiError extends Error {
  status?: number
  detail?: unknown
  network: boolean

  constructor(message: string, status?: number, detail?: unknown, network = false) {
    super(message)
    this.status = status
    this.detail = detail
    this.network = network
  }
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, init)
  if (!response.ok) throw new ApiError(`Request failed`, response.status, await response.json().catch(() => null))
  return response.json() as Promise<T>
}

export function getHealth(signal?: AbortSignal) {
  return request<{ status: 'ok' }>('/health', { signal })
}

export function startSimulation(req: SimulateRequestDto, signal?: AbortSignal) {
  return request<SimulationDto>('/simulate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req), signal })
}

export function getSimulation(id: string, signal?: AbortSignal) {
  return request<SimulationDto>(`/simulate/${id}`, { signal })
}

export function toSimulationError(error: unknown): SimulationError {
  if (error instanceof ApiError) {
    if (error.status === 404) return { kind: 'notFound', message: 'The service no longer has this simulation. It may have restarted.', retryable: true }
    if (error.status === 400 || error.status === 422) return { kind: 'badRequest', message: 'The service rejected the simulation request.', retryable: false }
  }
  return { kind: 'serviceUnreachable', message: 'The simulation service is unavailable.', retryable: true }
}
