import type { Edge, Node } from '@xyflow/react'

export type NodeVisual = 'default' | 'source' | 'target' | 'inTrace'
export type ArchNodeData = { label: string; type: string; visual?: NodeVisual }
export type ArchNode = Node<ArchNodeData, 'architecture'>
export type ArchEdge = Edge<{ kind: 'architecture' }, 'architecture'>
export type TraceEdgeState = 'past' | 'current' | 'upcoming'
export type TraceEdgeData = { step: number; total: number; latencyMs: number; packets: number; status: string; state: TraceEdgeState }
export type SimulationEdge = Edge<TraceEdgeData, 'simulation'>
export type Architecture = { nodes: ArchNode[]; edges: ArchEdge[]; version: number }

export type Command =
  | { kind: 'addNode'; label: string; type?: string }
  | { kind: 'addEdge'; from: string; to: string }
  | { kind: 'removeNode'; ref: string }
  | { kind: 'removeEdge'; from: string; to: string; directed: boolean }
  | { kind: 'renameNode'; ref: string; label: string }
  | { kind: 'undo' } | { kind: 'redo' } | { kind: 'reset' } | { kind: 'clear' } | { kind: 'clearHistory' }
  | { kind: 'simulate' } | { kind: 'help' }

export type ParseResult =
  | { ok: true; command: Command }
  | { ok: false; reason: 'empty' | 'unrecognized' | 'incomplete'; hint?: string }

export type Change =
  | { type: 'nodeAdded'; label: string }
  | { type: 'nodeRemoved'; label: string }
  | { type: 'nodeRenamed'; from: string; to: string }
  | { type: 'edgeAdded'; from: string; to: string }
  | { type: 'edgeRemoved'; from: string; to: string }

export type CommandError = {
  code: 'unknownNode' | 'ambiguousNode' | 'duplicateEdge' | 'selfLoop' | 'missingEdge'
    | 'invalidLabel' | 'nothingToUndo' | 'nothingToRedo' | 'unrecognized' | 'incomplete'
  message: string
  suggestions?: string[]
}

export type ChatEntry = {
  id: string
  at: number
  input: string
  status: 'success' | 'error' | 'info'
  message: string
  changes: Change[]
  suggestions?: string[]
}

export type SimNodeDto = { id: string; type?: string | null }
export type SimulateRequestDto = { nodes: SimNodeDto[] }
export type SimStatus = 'queued' | 'running' | 'completed'
export type SimTraceEdgeDto = {
  source: string
  target: string
  latency_ms: number
  packets: number
  status: string
}
export type SimulationDto = {
  simulation_id: string
  status: SimStatus
  edges: SimTraceEdgeDto[] | null
}

export type TraceStep = {
  index: number
  id: string
  source: string
  target: string
  latencyMs: number
  packets: number
  status: string
  description: string
}

export type SimulationError = {
  kind: 'serviceUnreachable' | 'badRequest' | 'notFound' | 'serverError' | 'timeout' | 'badResponse'
  message: string
  retryable: boolean
}

export type SimulationState =
  | { phase: 'idle' }
  | { phase: 'submitting'; runId: number; startedAt: number; snapshotVersion: number }
  | { phase: 'polling'; runId: number; simulationId: string; status: 'queued' | 'running'; startedAt: number; snapshotVersion: number }
  | { phase: 'completed'; simulationId: string; steps: TraceStep[]; currentIndex: number; snapshotVersion: number; completedAt: number }
  | { phase: 'invalidated'; reason: 'removed' }
  | { phase: 'failed'; error: SimulationError }
