import { describe, expect, it } from 'vitest'
import { copy } from '../copy'
import { describeOutcome } from '../domain/commands/execute'
import { EXAMPLE_COMMANDS, helpText, parseCommand } from '../domain/commands/parse'
import { toSimulationError } from '../api/simulationApi'
import { toTraceSteps } from '../domain/simulation/trace'
import { createSeedArchitecture } from '../domain/architecture'

const forbidden = /[—–;]/u
const pictographic = /\p{Extended_Pictographic}/u

function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(strings)
  if (typeof value === 'function') return strings(value(...Array.from({ length: value.length }, () => 1)))
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings)
  return []
}

describe('visible copy', () => {
  it('keeps copy module text free of forbidden punctuation and emoji', () => {
    for (const value of strings(copy)) {
      expect(value).not.toMatch(forbidden)
      expect(value).not.toMatch(pictographic)
    }
  })

  it('checks command, simulation, and trace message builders', () => {
    const architecture = createSeedArchitecture()
    const parsedExample = parseCommand('connect Web Server to Database')
    const built = [
      ...EXAMPLE_COMMANDS,
      helpText(),
      parsedExample.ok === false ? parsedExample.hint ?? '' : '',
      describeOutcome([
        { type: 'nodeAdded', label: 'Cache' },
        { type: 'nodeRemoved', label: 'Queue' },
        { type: 'nodeRenamed', from: 'Old', to: 'New' },
        { type: 'edgeAdded', from: 'Web Server', to: 'Cache' },
        { type: 'edgeRemoved', from: 'Web Server', to: 'Cache' },
      ]),
      toSimulationError(new Error()).message,
      ...toTraceSteps({
        simulation_id: 'check',
        status: 'completed',
        edges: [{ source: architecture.nodes[0].id, target: architecture.nodes[1].id, latency_ms: 10, packets: 20, status: 'success' }],
      }, architecture.nodes).map((step) => step.description),
    ]
    for (const value of built) {
      expect(value).not.toMatch(forbidden)
      expect(value).not.toMatch(pictographic)
    }
  })

  it('only lists command formats accepted by the parser', () => {
    const listedCommands = helpText()
      .split('\n')
      .filter((line) => line.startsWith('`') || line.startsWith('You can also'))
      .flatMap((line) => Array.from(line.matchAll(/`([^`]+)`/g), (match) => match[1]))

    expect(listedCommands.length).toBeGreaterThan(0)
    for (const command of listedCommands) {
      expect(parseCommand(command), command).toMatchObject({ ok: true })
    }
    expect(parseCommand('clear')).toMatchObject({ ok: false })
    expect(parseCommand('clear architecture')).toMatchObject({ ok: false })
    expect(parseCommand('clear command history')).toMatchObject({ ok: false })
  })
})
