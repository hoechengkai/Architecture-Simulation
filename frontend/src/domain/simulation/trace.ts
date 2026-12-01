import type { ArchNode, SimulationDto, SimulationError, TraceStep } from '../../types'

export function parseSimulationResponse(json: unknown): SimulationDto {
  if (!json || typeof json !== 'object') throw badResponse()
  const value = json as Record<string, unknown>
  if (typeof value.simulation_id !== 'string' || !['queued', 'running', 'completed'].includes(String(value.status))) throw badResponse()
  return value as unknown as SimulationDto
}

function badResponse(): SimulationError {
  return { kind: 'badResponse', message: 'The service returned an unexpected response.', retryable: true }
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
