import type { Architecture, Command, Change, CommandError } from '../../types'
import {
  addEdge,
  addNode,
  createSeedArchitecture,
  formatLabel,
  removeEdge,
  removeNode,
  renameNode,
  resolveNodeRef,
  type Resolution,
} from '../architecture'
import { helpText } from './parse'
import { copy } from '../../copy'

export type CommandOutcome = {
  ok: boolean
  message: string
  changes: Change[]
  architecture: Architecture
  suggestions?: string[]
  kind?: 'info' | 'error'
}

export type ResolvedCommand =
  | { kind: 'addNode'; label: string; type?: string }
  | { kind: 'addEdge'; fromId: string; toId: string }
  | { kind: 'removeNode'; id: string }
  | { kind: 'removeEdge'; fromId: string; toId: string; directed: boolean }
  | { kind: 'renameNode'; id: string; label: string }
  | Exclude<Command, { kind: 'addNode' | 'addEdge' | 'removeNode' | 'removeEdge' | 'renameNode' }>

export type ResolveResult = { ok: true; resolved: ResolvedCommand } | { ok: false; error: CommandError }

function resolutionError(ref: string, resolution: Exclude<Resolution, { kind: 'found' }>): CommandError {
  if (resolution.kind === 'ambiguous') {
    const labels = resolution.candidates.map((node) => node.data.label)
    return { code: 'ambiguousNode', message: `More than one node matches ${ref}. Choose ${labels.join(' or ')}.`, suggestions: labels.slice(0, 3) }
  }
  const suggestions = resolution.suggestions
  return {
    code: 'unknownNode',
    message: suggestions.length
      ? `No node named ${ref}. Did you mean ${suggestions.join(' or ')}?`
      : `No node named ${ref}.`,
    suggestions,
  }
}

function getNodeId(ref: string, architecture: Architecture): { id: string } | { error: CommandError } {
  const result = resolveNodeRef(ref, architecture.nodes)
  return result.kind === 'found' ? { id: result.node.id } : { error: resolutionError(ref, result) }
}

export function resolveCommand(command: Command, architecture: Architecture): ResolveResult {
  if (command.kind === 'addNode') return { ok: true, resolved: command }
  if (command.kind === 'addEdge') {
    const source = getNodeId(command.from, architecture)
    if ('error' in source) return { ok: false, error: source.error }
    const target = getNodeId(command.to, architecture)
    if ('error' in target) return { ok: false, error: target.error }
    return { ok: true, resolved: { kind: 'addEdge', fromId: source.id, toId: target.id } }
  }
  if (command.kind === 'removeNode' || command.kind === 'renameNode') {
    const node = getNodeId(command.ref, architecture)
    if ('error' in node) return { ok: false, error: node.error }
    return { ok: true, resolved: command.kind === 'removeNode'
      ? { kind: 'removeNode', id: node.id }
      : { kind: 'renameNode', id: node.id, label: command.label } }
  }
  if (command.kind === 'removeEdge') {
    const source = getNodeId(command.from, architecture)
    if ('error' in source) return { ok: false, error: source.error }
    const target = getNodeId(command.to, architecture)
    if ('error' in target) return { ok: false, error: target.error }
    return { ok: true, resolved: { kind: 'removeEdge', fromId: source.id, toId: target.id, directed: command.directed } }
  }
  return { ok: true, resolved: command }
}

function failure(architecture: Architecture, error: CommandError): CommandOutcome {
  return { ok: false, message: error.message, changes: [], architecture, suggestions: error.suggestions, kind: 'error' }
}

function fromOperation(architecture: Architecture, result: ReturnType<typeof addNode>, message?: string): CommandOutcome {
  if (result.ok === false) return failure(architecture, result.error)
  return { ok: true, message: message ?? describeOutcome(result.changes), changes: result.changes, architecture: result.architecture }
}

export function executeCommand(architecture: Architecture, command: Command): CommandOutcome {
  const resolution = resolveCommand(command, architecture)
  if (resolution.ok === false) return failure(architecture, resolution.error)
  const resolved = resolution.resolved
  switch (resolved.kind) {
    case 'addNode': {
      const result = addNode(architecture, { label: resolved.label, type: resolved.type })
      if (result.ok === false) return failure(architecture, result.error)
      const created = result.changes[0]
      if (created.type !== 'nodeAdded') return fromOperation(architecture, result)
      const requestedLabel = formatLabel(resolved.label)
      const duplicated = created.label.toLocaleLowerCase() !== requestedLabel.toLocaleLowerCase()
      const message = duplicated
        ? `A node named ${requestedLabel} already exists. Added ${created.label}.`
        : `Added node ${created.label}.`
      return fromOperation(architecture, result, message)
    }
    case 'addEdge': return fromOperation(architecture, addEdge(architecture, resolved.fromId, resolved.toId))
    case 'removeNode': {
      const result = removeNode(architecture, resolved.id)
      if (result.ok === false) return failure(architecture, result.error)
      const removed = result.changes.find((change) => change.type === 'nodeRemoved')
      const connections = result.changes.filter((change) => change.type === 'edgeRemoved').length
      const message = removed?.type === 'nodeRemoved'
        ? `Removed ${removed.label}${connections ? ` and ${connections} connection${connections === 1 ? '' : 's'}` : ''}.`
        : describeOutcome(result.changes)
      return fromOperation(architecture, result, message)
    }
    case 'removeEdge': return fromOperation(architecture, removeEdge(architecture, resolved.fromId, resolved.toId, { directed: resolved.directed }))
    case 'renameNode': return fromOperation(architecture, renameNode(architecture, resolved.id, resolved.label))
    case 'clear': return { ok: true, message: 'Cleared the architecture.', changes: [], architecture: { nodes: [], edges: [], version: architecture.version + 1 } }
    case 'clearHistory': return { ok: true, message: copy.history.cleared, changes: [], architecture, kind: 'info' }
    case 'reset': return { ok: true, message: 'Reset the architecture.', changes: [], architecture: { ...createSeedArchitecture(), version: architecture.version + 1 } }
    case 'help': return { ok: true, message: helpText(), changes: [], architecture, kind: 'info' }
    case 'simulate': return { ok: true, message: 'Run the simulation to see a trace.', changes: [], architecture, kind: 'info' }
    case 'undo': return failure(architecture, { code: 'nothingToUndo', message: 'There is no command to undo yet.' })
    case 'redo': return failure(architecture, { code: 'nothingToRedo', message: 'There is no command to redo yet.' })
    default: return failure(architecture, { code: 'unrecognized', message: 'That command was not recognized. Type help to see what is supported.' })
  }
}

export function describeOutcome(changes: Change[]): string {
  if (!changes.length) return 'No architecture changes were made.'
  return changes.map((change) => {
    switch (change.type) {
      case 'nodeAdded': return `Added node ${change.label}.`
      case 'nodeRemoved': return `Removed ${change.label}.`
      case 'nodeRenamed': return `Renamed ${change.from} to ${change.to}.`
      case 'edgeAdded': return `Connected ${change.from} to ${change.to}.`
      case 'edgeRemoved': return `Disconnected ${change.from} from ${change.to}.`
    }
  }).join(' ')
}
