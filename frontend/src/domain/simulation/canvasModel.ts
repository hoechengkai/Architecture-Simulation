import { MarkerType, type Edge, type Node } from '@xyflow/react'
import type { Architecture, SimulationEdge, SimulationState } from '../../types'

export function buildCanvasModel(input: { architecture: Architecture; simulation: SimulationState; showFullTrace: boolean }): { nodes: Node[]; edges: Edge[] } {
  const simulation = input.simulation
  if (simulation.phase !== 'completed') {
    return { nodes: input.architecture.nodes, edges: input.architecture.edges }
  }
  if (!simulation.steps.length) return { nodes: input.architecture.nodes, edges: input.architecture.edges }

  const { steps } = simulation
  const currentIndex = simulation.currentIndex
  const simulationId = simulation.simulationId
  const currentStep = steps[currentIndex]
  const nodes = input.architecture.nodes.map((node) => ({
    ...node,
    data: {
      ...node.data,
      visual: node.id === currentStep?.source ? 'source' as const : node.id === currentStep?.target ? 'target' as const : 'default' as const,
    },
  }))
  const traceSteps = input.showFullTrace
    ? steps
    : steps.filter((step) => step.index === currentIndex)
  const traceEdges: SimulationEdge[] = traceSteps.map((step) => ({
    id: `sim_${simulationId}_${step.index}`,
    source: step.source,
    target: step.target,
    type: 'simulation',
    markerEnd: { type: MarkerType.ArrowClosed, color: step.status === 'success' ? 'var(--trace)' : 'var(--danger)' },
    data: {
      step: step.index + 1,
      total: steps.length,
      latencyMs: step.latencyMs,
      packets: step.packets,
      status: step.status,
      state: step.index === currentIndex ? 'current' : step.index < currentIndex ? 'past' : 'upcoming',
    },
    zIndex: step.index === currentIndex ? 2 : 1,
  }))
  return { nodes, edges: [...input.architecture.edges, ...traceEdges] }
}
