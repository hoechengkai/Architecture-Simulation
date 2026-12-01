import { MarkerType, type XYPosition } from '@xyflow/react'
import type { Architecture, ArchNode, ArchEdge, Change, CommandError } from '../types'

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

export type Resolution =
  | { kind: 'found'; node: ArchNode }
  | { kind: 'ambiguous'; candidates: ArchNode[] }
  | { kind: 'notFound'; suggestions: string[] }

export type OpResult =
  | { ok: true; architecture: Architecture; changes: Change[] }
  | { ok: false; error: CommandError }

const fail = (code: CommandError['code'], message: string, suggestions?: string[]): OpResult => ({
  ok: false,
  error: { code, message, ...(suggestions?.length ? { suggestions } : {}) },
})

export function normalizeKey(value: string): string {
  return singularize(value.trim().replace(/["']/g, '').replace(/\s+/g, ' ').toLowerCase())
}

export function formatLabel(raw: string): string {
  const clean = raw.trim().replace(/\s+/g, ' ')
  if (/[A-Z]/.test(clean) && /[a-z]/.test(clean)) return clean
  return clean.toLowerCase().replace(/(^|[\s_-])([a-z])/g, (_, boundary: string, letter: string) => `${boundary}${letter.toUpperCase()}`)
}

export function validateLabel(raw: string): string | null {
  const label = raw.trim()
  if (!label) return 'Enter a node name.'
  if (label.length > 40) return 'Node names must be 40 characters or fewer.'
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(label)) return 'Use letters, numbers, spaces, hyphens, underscores or periods in node names.'
  return null
}

export function uniqueLabel(base: string, nodes: ArchNode[]): string {
  const existing = new Set(nodes.map((node) => normalizeKey(node.data.label)))
  if (!existing.has(normalizeKey(base))) return base
  let suffix = 2
  while (existing.has(normalizeKey(`${base} ${suffix}`))) suffix += 1
  return `${base} ${suffix}`
}

export function inferType(label: string): string {
  return NODE_CATALOG.find((item) => normalizeKey(item.type) === normalizeKey(label))?.type ?? label
}

function randomHex(bytes: Uint8Array): string {
  return [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('')
}

function randomId(prefix: string): string {
  const cryptoApi = globalThis.crypto
  if (cryptoApi?.randomUUID) return `${prefix}_${cryptoApi.randomUUID()}`
  if (cryptoApi?.getRandomValues) return `${prefix}_${randomHex(cryptoApi.getRandomValues(new Uint8Array(16)))}`
  return `${prefix}_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
}

export function createNodeId(): string { return randomId('node') }
export function createEdgeId(): string { return randomId('edge') }

export function editDistance(left: string, right: string): number {
  const a = normalizeKey(left)
  const b = normalizeKey(right)
  const row = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j += 1) {
      const above = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1))
      diagonal = above
    }
  }
  return row[b.length]
}

function singularize(value: string): string {
  if (value.endsWith('ies') && value.length > 3) return `${value.slice(0, -3)}y`
  if (value.endsWith('sses')) return value.slice(0, -2)
  if (value.endsWith('s') && !value.endsWith('ss') && value.length > 1) return value.slice(0, -1)
  return value
}

function closeForms(value: string): string[] {
  const normalized = normalizeKey(value)
  return [...new Set([normalized, singularize(normalized), `${normalized}s`, `${normalized}es`])]
}

export function suggestLabels(ref: string, nodes: ArchNode[], limit = 3): string[] {
  const scored = nodes
    .map((node, index) => ({ label: node.data.label, index, distance: editDistance(ref, node.data.label) }))
    .filter((entry) => entry.distance <= 2)
    .sort((a, b) => a.distance - b.distance || a.index - b.index)
  return [...new Set(scored.map((entry) => entry.label))].slice(0, limit)
}

export function resolveNodeRef(ref: string, nodes: ArchNode[]): Resolution {
  const key = normalizeKey(ref)
  const choose = (matches: ArchNode[]): Resolution | null => {
    if (matches.length === 1) return { kind: 'found', node: matches[0] }
    if (matches.length > 1) return { kind: 'ambiguous', candidates: matches }
    return null
  }
  const id = nodes.find((node) => node.id === ref.trim())
  if (id) return { kind: 'found', node: id }
  const labelMatch = choose(nodes.filter((node) => normalizeKey(node.data.label) === key))
  if (labelMatch) return labelMatch
  const typeMatch = choose(nodes.filter((node) => normalizeKey(node.data.type) === key))
  if (typeMatch) return typeMatch

  const alias = NODE_CATALOG.find((item) => item.aliases.some((value) => normalizeKey(value) === key))
  if (alias) {
    const aliasMatch = choose(nodes.filter((node) => normalizeKey(node.data.type) === normalizeKey(alias.type)))
    if (aliasMatch) return aliasMatch
  }

  const forms = new Set(closeForms(key))
  const relaxed = choose(nodes.filter((node) => {
    const label = normalizeKey(node.data.label)
    const type = normalizeKey(node.data.type)
    return [...forms].some((form) => form === singularize(label) || form === label || form === singularize(type) || form === type || label.startsWith(form) || type.startsWith(form))
  }))
  return relaxed ?? { kind: 'notFound', suggestions: suggestLabels(ref, nodes) }
}

function withVersion(architecture: Architecture, nodes: ArchNode[], edges: ArchEdge[]): Architecture {
  return { nodes, edges, version: architecture.version + 1 }
}

export function addNode(architecture: Architecture, input: { label: string; type?: string }): OpResult {
  const invalid = validateLabel(input.label)
  if (invalid) return fail('invalidLabel', invalid)
  const base = formatLabel(input.label)
  const label = uniqueLabel(base, architecture.nodes)
  const node: ArchNode = {
    id: createNodeId(),
    type: 'architecture',
    ariaLabel: `${label}, ${input.type?.trim() || inferType(base)}`,
    position: findFreeSlot(architecture.nodes),
    data: { label, type: input.type?.trim() || inferType(base) },
  }
  return { ok: true, architecture: withVersion(architecture, [...architecture.nodes, node], architecture.edges), changes: [{ type: 'nodeAdded', label }] }
}

export function addEdge(architecture: Architecture, sourceId: string, targetId: string): OpResult {
  const source = architecture.nodes.find((node) => node.id === sourceId)
  const target = architecture.nodes.find((node) => node.id === targetId)
  if (!source || !target) return fail('unknownNode', 'A connection needs two nodes that exist.')
  if (sourceId === targetId) return fail('selfLoop', 'A node cannot connect to itself.')
  if (architecture.edges.some((edge) => edge.source === sourceId && edge.target === targetId)) {
    return fail('duplicateEdge', `${source.data.label} is already connected to ${target.data.label}.`)
  }
  const edge: ArchEdge = { id: createEdgeId(), type: 'architecture', source: sourceId, target: targetId, markerEnd: MarkerType.ArrowClosed, data: { kind: 'architecture' } }
  return { ok: true, architecture: withVersion(architecture, architecture.nodes, [...architecture.edges, edge]), changes: [{ type: 'edgeAdded', from: source.data.label, to: target.data.label }] }
}

export function removeNode(architecture: Architecture, id: string): OpResult {
  const node = architecture.nodes.find((item) => item.id === id)
  if (!node) return fail('unknownNode', 'That node does not exist.')
  const edges = architecture.edges.filter((edge) => edge.source !== id && edge.target !== id)
  const changes: Change[] = [{ type: 'nodeRemoved', label: node.data.label }]
  for (const edge of architecture.edges.filter((item) => item.source === id || item.target === id)) {
    changes.push({
      type: 'edgeRemoved',
      from: architecture.nodes.find((item) => item.id === edge.source)?.data.label ?? '',
      to: architecture.nodes.find((item) => item.id === edge.target)?.data.label ?? '',
    })
  }
  return { ok: true, architecture: withVersion(architecture, architecture.nodes.filter((item) => item.id !== id), edges), changes }
}

export function removeEdge(architecture: Architecture, sourceId: string, targetId: string, options: { directed: boolean }): OpResult {
  const source = architecture.nodes.find((node) => node.id === sourceId)
  const target = architecture.nodes.find((node) => node.id === targetId)
  if (!source || !target) return fail('unknownNode', 'A connection needs two nodes that exist.')
  const edges = architecture.edges.filter((edge) => {
    const matches = edge.source === sourceId && edge.target === targetId
    const reverse = !options.directed && edge.source === targetId && edge.target === sourceId
    return !matches && !reverse
  })
  if (edges.length === architecture.edges.length) return fail('missingEdge', `${source.data.label} is not connected to ${target.data.label}.`)
  const changes = architecture.edges.filter((edge) => !edges.includes(edge)).map((edge) => ({
    type: 'edgeRemoved' as const,
    from: architecture.nodes.find((node) => node.id === edge.source)?.data.label ?? '',
    to: architecture.nodes.find((node) => node.id === edge.target)?.data.label ?? '',
  }))
  return { ok: true, architecture: withVersion(architecture, architecture.nodes, edges), changes }
}

export function renameNode(architecture: Architecture, id: string, rawLabel: string): OpResult {
  const node = architecture.nodes.find((item) => item.id === id)
  if (!node) return fail('unknownNode', 'That node does not exist.')
  const invalid = validateLabel(rawLabel)
  if (invalid) return fail('invalidLabel', invalid)
  const label = formatLabel(rawLabel)
  if (architecture.nodes.some((item) => item.id !== id && normalizeKey(item.data.label) === normalizeKey(label))) {
    return fail('invalidLabel', `A node named ${label} already exists.`)
  }
  const nodes = architecture.nodes.map((item) => item.id === id ? { ...item, ariaLabel: `${label}, ${inferType(label)}`, data: { ...item.data, label, type: inferType(label) } } : item)
  return { ok: true, architecture: withVersion(architecture, nodes, architecture.edges), changes: [{ type: 'nodeRenamed', from: node.data.label, to: label }] }
}

export function findFreeSlot(nodes: ArchNode[]): XYPosition {
  const width = 208
  const height = 64
  const gap = 48
  const top = nodes.length ? Math.min(...nodes.map((node) => node.position.y)) : 64
  for (let index = 0; ; index += 1) {
    const position = { x: 64 + (index % 4) * 320, y: top + Math.floor(index / 4) * 176 }
    const clear = nodes.every((node) => {
      const separatedX = position.x + width + gap <= node.position.x || node.position.x + width + gap <= position.x
      const separatedY = position.y + height + gap <= node.position.y || node.position.y + height + gap <= position.y
      return separatedX || separatedY
    })
    if (clear) return position
  }
}

export function createSeedArchitecture(): Architecture {
  const nodes: ArchNode[] = [
    { id: 'node_internet', type: 'architecture', ariaLabel: 'Internet, Internet', position: { x: 64, y: 128 }, data: { label: 'Internet', type: 'Internet' } },
    { id: 'node_web_server', type: 'architecture', ariaLabel: 'Web Server, Web Server', position: { x: 384, y: 128 }, data: { label: 'Web Server', type: 'Web Server' } },
    { id: 'node_database', type: 'architecture', ariaLabel: 'Database, Database', position: { x: 704, y: 128 }, data: { label: 'Database', type: 'Database' } },
  ]
  const edges: ArchEdge[] = [
    { id: 'edge_internet_web', type: 'architecture', source: nodes[0].id, target: nodes[1].id, markerEnd: MarkerType.ArrowClosed, data: { kind: 'architecture' } },
    { id: 'edge_web_database', type: 'architecture', source: nodes[1].id, target: nodes[2].id, markerEnd: MarkerType.ArrowClosed, data: { kind: 'architecture' } },
  ]
  return { nodes, edges, version: 1 }
}
