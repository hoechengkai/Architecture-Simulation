import { createContext, useContext, useReducer, type ReactNode } from 'react'
import type { NodeChange } from '@xyflow/react'
import type { Architecture, ArchNode, ChatEntry, SimulationState, SimulationError, TraceStep } from './types'
import { createSeedArchitecture } from './domain/architecture'
import type { CommandOutcome } from './domain/commands/execute'

export type ArchState = { present: Architecture; past: Architecture[]; future: Architecture[]; chat: ChatEntry[] }
export type ArchAction =
  | { type: 'command/applied'; input: string; outcome: CommandOutcome }
  | { type: 'command/failed'; input: string; message: string; suggestions?: string[] }
  | { type: 'nodes/changed'; changes: NodeChange<ArchNode>[] }
  | { type: 'undo' } | { type: 'redo' } | { type: 'reset' }
  | { type: 'chat/info'; input: string; message: string }

export type SimAction =
  | { type: 'run/submitting' }
  | { type: 'run/polling'; simulationId: string; status: 'queued' | 'running'; startedAt: number; snapshotVersion: number }
  | { type: 'run/completed'; simulationId: string; steps: TraceStep[]; snapshotVersion: number }
  | { type: 'run/failed'; error: SimulationError }
  | { type: 'run/cancelled' }
  | { type: 'step/set'; index: number } | { type: 'step/next' } | { type: 'step/prev' }
  | { type: 'trace/clear' }

export function architectureReducer(state: ArchState, action: ArchAction): ArchState {
  if (action.type === 'reset') return { present: createSeedArchitecture(), past: [], future: [], chat: [] }
  if (action.type === 'nodes/changed') return state
  return state
}

export function simulationReducer(state: SimulationState, action: SimAction): SimulationState {
  switch (action.type) {
    case 'run/submitting': return { phase: 'submitting' }
    case 'run/cancelled': return { phase: 'idle' }
    case 'trace/clear': return { phase: 'idle' }
    default: return state
  }
}

const seed: ArchState = { present: createSeedArchitecture(), past: [], future: [], chat: [] }
const ArchitectureContext = createContext<ArchState | null>(null)
const SimulationContext = createContext<{ state: SimulationState; dispatch: (action: SimAction) => void } | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [architecture] = useReducer(architectureReducer, seed)
  const [simulation, simulationDispatch] = useReducer(simulationReducer, { phase: 'idle' })
  return (
    <ArchitectureContext.Provider value={architecture}>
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
