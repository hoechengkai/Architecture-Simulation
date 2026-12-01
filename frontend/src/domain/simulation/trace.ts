import type { ArchNode, SimTraceEdgeDto, SimulationDto, TraceStep } from '../../types'
import { SimulationResponseError } from '../../api/errors'

export function parseSimulationResponse(json: unknown): SimulationDto {
  if (!json || typeof json !== 'object' || Array.isArray(json)) throw badResponse()
  const value = json as Record<string, unknown>
  if (typeof value.simulation_id !== 'string' || !value.simulation_id.trim()) throw badResponse()
  if (!['queued', 'running', 'completed'].includes(String(value.status))) throw badResponse()
  if (value.status === 'completed') {
    if (!Array.isArray(value.edges)) throw badResponse()
    const edges: SimTraceEdgeDto[] = value.edges.map((edge) => {
      if (!edge || typeof edge !== 'object' || Array.isArray(edge)) throw badResponse()
      const record = edge as Record<string, unknown>
      if (typeof record.source !== 'string' || !record.source.trim() || typeof record.target !== 'string' || !record.target.trim()
        || !Number.isFinite(record.latency_ms) || !Number.isFinite(record.packets)
        || typeof record.status !== 'string') throw badResponse()
      return {
        source: record.source,
        target: record.target,
        latency_ms: record.latency_ms as number,
        packets: record.packets as number,
        status: record.status,
      }
    })
    return { simulation_id: value.simulation_id, status: 'completed', edges }
  }
  if (value.edges !== undefined && value.edges !== null) throw badResponse()
  if (value.status !== 'queued' && value.status !== 'running') throw badResponse()
  return { simulation_id: value.simulation_id, status: value.status, edges: null }
}

function badResponse(): SimulationResponseError {
  return new SimulationResponseError()
}

export function toTraceSteps(dto: SimulationDto, nodes: ArchNode[]): TraceStep[] {
  const labels = new Map(nodes.map((node) => [node.id, node.data.label]))
  return (dto.edges ?? []).map((edge, index, all) => ({
    index,
    id: `sim_${dto.simulation_id}_${index}`,
    source: edge.source,
    target: edge.target,
    latencyMs: edge.latency_ms,
    packets: edge.packets,
    status: edge.status,
    description: `Step ${index + 1} of ${all.length}. ${labels.get(edge.source) ?? edge.source} sends ${edge.packets} packets to ${labels.get(edge.target) ?? edge.target}. Latency ${edge.latency_ms} ms. Status ${edge.status}.`,
  }))
}
