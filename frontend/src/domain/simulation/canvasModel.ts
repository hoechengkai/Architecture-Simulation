import type { Edge, Node } from '@xyflow/react'
import type { Architecture, SimulationState } from '../../types'

export function buildCanvasModel(input: { architecture: Architecture; simulation: SimulationState; showFullTrace: boolean }): { nodes: Node[]; edges: Edge[] } {
  return { nodes: input.architecture.nodes, edges: input.architecture.edges }
}
