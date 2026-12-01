import type { XYPosition } from '@xyflow/react'
import type { Architecture, ArchNode, ArchEdge } from '../types'

export const NODE_CATALOG = [
  { type: 'Internet', aliases: ['internet', 'net'], icon: 'globe' },
  { type: 'Web Server', aliases: ['web', 'ws', 'web server'], icon: 'server' },
  { type: 'Database', aliases: ['database', 'db'], icon: 'database' },
  { type: 'Load Balancer', aliases: ['load balancer', 'lb'], icon: 'network' },
  { type: 'Cache', aliases: ['cache'], icon: 'layers' },
  { type: 'API Gateway', aliases: ['api gateway'], icon: 'gateway' },
  { type: 'Firewall', aliases: ['firewall'], icon: 'shield' },
  { type: 'Queue', aliases: ['queue'], icon: 'list' },
  { type: 'Client', aliases: ['client'], icon: 'monitor' },
] as const

export function normalizeKey(value: string): string {
  return value.trim().replace(/['"]/g, '').replace(/\s+/g, ' ').toLowerCase()
}

export function inferType(label: string): string {
  const match = NODE_CATALOG.find((item) => normalizeKey(item.type) === normalizeKey(label))
  return match?.type ?? label
}

export function createNodeId(): string {
  return `node_${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)}`
}

export function createEdgeId(): string {
  return `edge_${Math.random().toString(36).slice(2)}`
}

export function findFreeSlot(nodes: ArchNode[]): XYPosition {
  const index = nodes.length
  return { x: 64 + (index % 4) * 256, y: 64 + Math.floor(index / 4) * 128 }
}

export function createSeedArchitecture(): Architecture {
  const nodes: ArchNode[] = [
    { id: 'node_internet', type: 'architecture', position: { x: 64, y: 128 }, data: { label: 'Internet', type: 'Internet' } },
    { id: 'node_web_server', type: 'architecture', position: { x: 320, y: 128 }, data: { label: 'Web Server', type: 'Web Server' } },
    { id: 'node_database', type: 'architecture', position: { x: 576, y: 128 }, data: { label: 'Database', type: 'Database' } },
  ]
  const edges: ArchEdge[] = [
    { id: 'edge_internet_web', type: 'architecture', source: nodes[0].id, target: nodes[1].id, data: { kind: 'architecture' } },
    { id: 'edge_web_database', type: 'architecture', source: nodes[1].id, target: nodes[2].id, data: { kind: 'architecture' } },
  ]
  return { nodes, edges, version: 1 }
}
