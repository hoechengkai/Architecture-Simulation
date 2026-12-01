import { describe, expect, it } from 'vitest'
import type { NodeChange } from '@xyflow/react'
import { architectureReducer, processCommandBatch, type ArchState } from '../state'
import type { ArchNode } from '../types'
import { createSeedArchitecture } from '../domain/architecture'
import { executeCommand } from '../domain/commands/execute'

const initialState = (): ArchState => ({ present: createSeedArchitecture(), past: [], future: [], chat: [] })

const applied = (state: ArchState, input: string, label: string, id: string) => {
  const outcome = executeCommand(state.present, { kind: 'addNode', label })
  return architectureReducer(state, { type: 'command/applied', input, outcome, id, at: Number(id) || 1 })
}

describe('architecture history reducer', () => {
  it('records each successful structural command as an undo step', () => {
    const first = applied(initialState(), 'add node Cache', 'Cache', '1')
    const second = applied(first, 'add node Queue', 'Queue', '2')
    expect(second.present.nodes.map((node) => node.data.label)).toContain('Queue')
    expect(second.past).toHaveLength(2)
    expect(second.chat.map((entry) => entry.status)).toEqual(['success', 'success'])
  })

  it('undoes and redoes snapshots with informational chat entries', () => {
    const original = initialState()
    const changed = applied(original, 'add node Cache', 'Cache', '1')
    const undone = architectureReducer(changed, { type: 'undo', id: '2', at: 2 })
    expect(undone.present).toBe(original.present)
    expect(undone.past).toHaveLength(0)
    expect(undone.future).toEqual([changed.present])
    expect(undone.chat.at(-1)).toMatchObject({ status: 'info', input: 'undo' })

    const redone = architectureReducer(undone, { type: 'redo', id: '3', at: 3 })
    expect(redone.present).toBe(changed.present)
    expect(redone.future).toHaveLength(0)
    expect(redone.chat.at(-1)).toMatchObject({ status: 'info', input: 'redo' })
  })

  it('clears the redo branch after a new successful command', () => {
    const first = applied(initialState(), 'add node Cache', 'Cache', '1')
    const undone = architectureReducer(first, { type: 'undo', id: '2', at: 2 })
    const branched = applied(undone, 'add node Queue', 'Queue', '3')
    expect(branched.future).toHaveLength(0)
    expect(branched.present.nodes.some((node) => node.data.label === 'Queue')).toBe(true)
    const redoBoundary = architectureReducer(branched, { type: 'redo', id: '4', at: 4 })
    expect(redoBoundary.present).toBe(branched.present)
    expect(redoBoundary.past).toBe(branched.past)
    expect(redoBoundary.future).toBe(branched.future)
  })

  it('does not add history for failed or informational commands', () => {
    const state = initialState()
    const failed = executeCommand(state.present, { kind: 'removeNode', ref: 'Missing' })
    const afterFailure = architectureReducer(state, { type: 'command/applied', input: 'remove node Missing', outcome: failed, id: '1', at: 1 })
    const info = executeCommand(afterFailure.present, { kind: 'help' })
    const afterInfo = architectureReducer(afterFailure, { type: 'command/applied', input: 'help', outcome: info, id: '2', at: 2 })
    expect(afterInfo.present).toBe(state.present)
    expect(afterInfo.past).toHaveLength(0)
    expect(afterInfo.future).toHaveLength(0)
    expect(afterInfo.chat.map((entry) => entry.status)).toEqual(['error', 'info'])
  })

  it('preserves both history stacks across failures and informational lines', () => {
    const changed = applied(initialState(), 'add node Cache', 'Cache', '1')
    const undone = architectureReducer(changed, { type: 'undo', id: '2', at: 2 })
    const failed = executeCommand(undone.present, { kind: 'removeNode', ref: 'Missing' })
    const afterFailure = architectureReducer(undone, { type: 'command/applied', input: 'remove node Missing', outcome: failed, id: '3', at: 3 })
    const info = executeCommand(afterFailure.present, { kind: 'help' })
    const afterInfo = architectureReducer(afterFailure, { type: 'command/applied', input: 'help', outcome: info, id: '4', at: 4 })
    expect(afterInfo.past).toBe(undone.past)
    expect(afterInfo.future).toBe(undone.future)
  })

  it('keeps canvas layout changes outside command history', () => {
    const state = initialState()
    const position: NodeChange<ArchNode> = { id: 'node_internet', type: 'position', position: { x: 200, y: 300 } }
    const moved = architectureReducer(state, { type: 'nodes/changed', changes: [position] })
    expect(moved.present.nodes[0].position).toEqual({ x: 200, y: 300 })
    expect(moved.present.version).toBe(state.present.version)
    expect(moved.past).toHaveLength(0)

    const remove: NodeChange<ArchNode> = { id: 'node_internet', type: 'remove' }
    expect(architectureReducer(moved, { type: 'nodes/changed', changes: [remove] })).toBe(moved)
  })

  it('keeps empty undo and redo at their boundary', () => {
    const state = initialState()
    expect(architectureReducer(state, { type: 'undo', id: '1', at: 1 }).present).toBe(state.present)
    expect(architectureReducer(state, { type: 'redo', id: '2', at: 2 }).present).toBe(state.present)
  })

  it('processes a multi-line batch in order without rolling back or stopping on errors', () => {
    const batch = processCommandBatch(
      'add node Cache\nremove node Missing\nconnect Web Server to Cache\nsimulate\nadd node Queue',
      initialState(),
      (_input, index) => ({ id: `batch-${index}`, at: index }),
    )
    expect(batch.lines.map((line) => line.state.chat.at(-1)?.status)).toEqual(['success', 'error', 'success', 'info', 'success'])
    expect(batch.lines[1].state.present).toBe(batch.lines[0].state.present)
    const simulationSnapshot = batch.lines[3].outcome?.architecture
    expect(simulationSnapshot?.nodes.some((node) => node.data.label === 'Cache')).toBe(true)
    expect(simulationSnapshot?.nodes.some((node) => node.data.label === 'Queue')).toBe(false)
    expect(batch.state.present.edges).toHaveLength(3)
    expect(batch.state.present.nodes.some((node) => node.data.label === 'Queue')).toBe(true)
    expect(batch.state.past).toHaveLength(3)
  })

  it('processes undo and redo in a multi-line batch', () => {
    const batch = processCommandBatch(
      'add node Cache\nundo\nredo',
      initialState(),
      (_input, index) => ({ id: `history-${index}`, at: index }),
    )
    expect(batch.lines[1].state.present.nodes.some((node) => node.data.label === 'Cache')).toBe(false)
    expect(batch.lines[2].state.present.nodes.some((node) => node.data.label === 'Cache')).toBe(true)
    expect(batch.state.past).toHaveLength(1)
    expect(batch.state.future).toHaveLength(0)
  })

  it('records clear and reset as structural history steps', () => {
    const cleared = processCommandBatch('clear nodes', initialState(), () => ({ id: 'clear', at: 1 })).state
    expect(cleared.present.nodes).toHaveLength(0)
    expect(cleared.past).toHaveLength(1)
    const restored = architectureReducer(cleared, { type: 'undo', id: 'undo-clear', at: 2 })
    expect(restored.present.nodes).toHaveLength(3)

    const resetAfterClear = processCommandBatch('reset', cleared, () => ({ id: 'reset', at: 3 })).state
    expect(resetAfterClear.present.nodes).toHaveLength(3)
    expect(resetAfterClear.past).toHaveLength(2)
  })
})
