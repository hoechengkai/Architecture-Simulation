import type { ArchEdge, ArchNode, SimulateRequestDto } from '../../types'

export function orderNodesForSimulation(nodes: ArchNode[], edges: ArchEdge[]): ArchNode[] {
  const incoming = new Map(nodes.map((node) => [node.id, 0]))
  const outgoing = new Map(nodes.map((node) => [node.id, [] as string[]]))
  for (const edge of edges) {
    if (!incoming.has(edge.source) || !incoming.has(edge.target)) continue
    incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1)
    outgoing.get(edge.source)?.push(edge.target)
  }
  const byCreation = new Map(nodes.map((node, index) => [node.id, index]))
  const ordered: ArchNode[] = []
  const queue = nodes.filter((node) => incoming.get(node.id) === 0).sort((a, b) => (byCreation.get(a.id) ?? 0) - (byCreation.get(b.id) ?? 0))
  while (queue.length) {
    const node = queue.shift()!
    ordered.push(node)
    for (const target of outgoing.get(node.id) ?? []) {
      const next = (incoming.get(target) ?? 0) - 1
      incoming.set(target, next)
      if (next === 0) queue.push(nodes.find((candidate) => candidate.id === target)!)
    }
  }
  const queuedIds = new Set(ordered.map((node) => node.id))
  for (const node of nodes) if (!queuedIds.has(node.id)) ordered.push(node)
  return ordered
}

export function toSimulateRequest(nodes: ArchNode[], edges: ArchEdge[]): SimulateRequestDto {
  return { nodes: orderNodesForSimulation(nodes, edges).map((node) => ({ id: node.id, type: node.data.type })) }
}
