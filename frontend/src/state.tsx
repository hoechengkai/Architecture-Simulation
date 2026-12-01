import { createContext, useContext, useReducer, type ReactNode } from 'react'
import { NodeChangeset, type NodeChange } from '@xyflow/react'
import type { Architecture, ArchNode, ChatEntry, SimulationState, SimulationError, TraceStep } from './types'
import { createSeedArchitecture } from './domain/architecture'
import type { CommandOutcome } from './domain/commands/execute'
import { executeCommand } from './domain/commands/execute'
import { EXAMPLE_COMMANDS, parseCommand, splitLines } from './domain/commands/parse'
import { copy } from './copy'

export type ArchState = { present: Architecture; past: Architecture[]; future: Architecture[]; chat: ChatEntry[] }
export type ArchAction =
  | { type: 'batch/process'; input: string; meta: ChatMeta[] }
  | { type: 'command/applied'; input: string; outcome: CommandOutcome; id: string; at: number }
  | { type: 'command/failed'; input: string; message: string; suggestions?: string[]; id: string; at: number }
  | { type: 'nodes/changed'; changes: NodeChange<ArchNode>[] }
  | { type: 'undo'; id: string; at: number } | { type: 'redo'; id: string; at: number } | { type: 'reset' }
  | { type: 'history/clear'; id: string; at: number }
  | { type: 'chat/info'; input: string; message: string; id: string; at: number }

export type ChatMeta = { id: string; at: number }
export type ProcessedCommandLine = { input: string; state: ArchState; outcome?: CommandOutcome }

export function processCommandBatch(
  rawInput: string,
  initialState: ArchState,
  createMeta: (input: string, index: number) => ChatMeta,
): { state: ArchState; lines: ProcessedCommandLine[] } {
  let state = initialState
  const lines: ProcessedCommandLine[] = []
  for (const [index, input] of splitLines(rawInput).entries()) {
    const meta = createMeta(input, index)
    const parsed = parseCommand(input)
    if (parsed.ok === false) {
      state = architectureReducer(state, {
        type: 'command/failed',
        input,
        message: parsed.hint ?? copy.unknownCommand,
        ...(parsed.reason === 'unrecognized' ? { suggestions: EXAMPLE_COMMANDS.slice(0, 3) } : {}),
        id: meta.id,
        at: meta.at,
      })
      lines.push({ input, state })
      continue
    }
    if (parsed.command.kind === 'undo' || parsed.command.kind === 'redo') {
      state = architectureReducer(state, { type: parsed.command.kind, ...meta })
      lines.push({ input, state })
      continue
    }
    if (parsed.command.kind === 'clearHistory') {
      state = architectureReducer(state, { type: 'history/clear', ...meta })
      lines.push({ input, state })
      continue
    }
    const outcome = executeCommand(state.present, parsed.command)
    state = architectureReducer(state, { type: 'command/applied', input, outcome, ...meta })
    lines.push({ input, state, outcome })
  }
  return { state, lines }
}

export type SimAction =
  | { type: 'run/submitting'; runId: number; startedAt: number; snapshotVersion: number }
  | { type: 'run/polling'; runId: number; simulationId: string; status: 'queued' | 'running'; startedAt: number; snapshotVersion: number }
  | { type: 'run/completed'; runId: number; simulationId: string; steps: TraceStep[]; snapshotVersion: number }
  | { type: 'run/failed'; error: SimulationError }
  | { type: 'run/cancelled' }
  | { type: 'step/set'; index: number } | { type: 'step/next' } | { type: 'step/prev' }
  | { type: 'trace/clear' } | { type: 'trace/invalidated'; reason: 'removed' }

export function architectureReducer(state: ArchState, action: ArchAction): ArchState {
  if (action.type === 'batch/process') {
    return processCommandBatch(action.input, state, (_input, index) => action.meta[index] ?? { id: `missing-${index}`, at: 0 }).state
  }
  if (action.type === 'reset') return { present: createSeedArchitecture(), past: [], future: [], chat: [] }
  if (action.type === 'nodes/changed') {
    const changes = action.changes.filter((change) => change.type !== 'remove')
    if (!changes.length) return state
    return { ...state, present: { ...state.present, nodes: new NodeChangeset<ArchNode>(changes).applyTo(state.present.nodes) } }
  }
  if (action.type === 'command/applied') {
    const { outcome } = action
    const entry: ChatEntry = {
      id: action.id,
      at: action.at,
      input: action.input,
      status: outcome.kind === 'info' ? 'info' : outcome.ok ? 'success' : 'error',
      message: outcome.message,
      changes: outcome.changes,
      ...(outcome.suggestions ? { suggestions: outcome.suggestions } : {}),
    }
    if (!outcome.ok) return { ...state, chat: [...state.chat, entry] }
    const structural = outcome.architecture.version !== state.present.version
    return {
      present: outcome.architecture,
      past: structural ? [...state.past, state.present] : state.past,
      future: structural ? [] : state.future,
      chat: [...state.chat, entry],
    }
  }
  if (action.type === 'command/failed') {
    const entry: ChatEntry = { id: action.id, at: action.at, input: action.input, status: 'error', message: action.message, changes: [], ...(action.suggestions ? { suggestions: action.suggestions } : {}) }
    return { ...state, chat: [...state.chat, entry] }
  }
  if (action.type === 'chat/info') {
    const entry: ChatEntry = { id: action.id, at: action.at, input: action.input, status: 'info', message: action.message, changes: [] }
    return { ...state, chat: [...state.chat, entry] }
  }
  if (action.type === 'history/clear') {
    return {
      ...state,
      chat: [{ id: action.id, at: action.at, input: 'clear history', status: 'info', message: copy.history.cleared, changes: [] }],
    }
  }
  if (action.type === 'undo') {
    const previous = state.past.at(-1)
    if (!previous) {
      return { ...state, chat: [...state.chat, { id: action.id, at: action.at, input: 'undo', status: 'info', message: copy.history.undoEmpty, changes: [] }] }
    }
    return {
      present: previous,
      past: state.past.slice(0, -1),
      future: [state.present, ...state.future],
      chat: [...state.chat, { id: action.id, at: action.at, input: 'undo', status: 'info', message: copy.history.undone, changes: [] }],
    }
  }
  if (action.type === 'redo') {
    const next = state.future[0]
    if (!next) {
      return { ...state, chat: [...state.chat, { id: action.id, at: action.at, input: 'redo', status: 'info', message: copy.history.redoEmpty, changes: [] }] }
    }
    return {
      present: next,
      past: [...state.past, state.present],
      future: state.future.slice(1),
      chat: [...state.chat, { id: action.id, at: action.at, input: 'redo', status: 'info', message: copy.history.redone, changes: [] }],
    }
  }
  return state
}

export function simulationReducer(state: SimulationState, action: SimAction): SimulationState {
  switch (action.type) {
    case 'run/submitting': return { phase: 'submitting', runId: action.runId, startedAt: action.startedAt, snapshotVersion: action.snapshotVersion }
    case 'run/polling': return { phase: 'polling', runId: action.runId, simulationId: action.simulationId, status: action.status, startedAt: action.startedAt, snapshotVersion: action.snapshotVersion }
    case 'run/completed': return {
      phase: 'completed',
      simulationId: action.simulationId,
      steps: action.steps,
      currentIndex: 0,
      snapshotVersion: action.snapshotVersion,
      completedAt: Date.now(),
    }
    case 'run/failed': return { phase: 'failed', error: action.error }
    case 'run/cancelled': return { phase: 'idle' }
    case 'trace/clear': return { phase: 'idle' }
    case 'trace/invalidated': return state.phase === 'invalidated' ? state : { phase: 'invalidated', reason: action.reason }
    case 'step/set':
      return state.phase === 'completed'
        ? { ...state, currentIndex: Math.max(0, Math.min(action.index, Math.max(state.steps.length - 1, 0))) }
        : state
    case 'step/next':
      return state.phase === 'completed'
        ? { ...state, currentIndex: Math.min(state.currentIndex + 1, Math.max(state.steps.length - 1, 0)) }
        : state
    case 'step/prev':
      return state.phase === 'completed' ? { ...state, currentIndex: Math.max(0, state.currentIndex - 1) } : state
    default: return state
  }
}

const seed: ArchState = { present: createSeedArchitecture(), past: [], future: [], chat: [] }
const ArchitectureContext = createContext<{ state: ArchState; dispatch: (action: ArchAction) => void } | null>(null)
const SimulationContext = createContext<{ state: SimulationState; dispatch: (action: SimAction) => void } | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [architecture, architectureDispatch] = useReducer(architectureReducer, seed)
  const [simulation, simulationDispatch] = useReducer(simulationReducer, { phase: 'idle' })
  return (
      <ArchitectureContext.Provider value={{ state: architecture, dispatch: architectureDispatch }}>
      <SimulationContext.Provider value={{ state: simulation, dispatch: simulationDispatch }}>
        {children}
      </SimulationContext.Provider>
    </ArchitectureContext.Provider>
  )
}

export function useArchitecture() {
  const context = useContext(ArchitectureContext)
  if (!context) throw new Error('useArchitecture must be used within AppProvider')
  return context
}

export function useSimulation() {
  const context = useContext(SimulationContext)
  if (!context) throw new Error('useSimulation must be used within AppProvider')
  return context
}
