import type { Architecture, Command, Change } from '../../types'

export type CommandOutcome = {
  ok: boolean
  message: string
  changes: Change[]
  architecture: Architecture
  suggestions?: string[]
}

export function executeCommand(architecture: Architecture, command: Command): CommandOutcome {
  void command
  return { ok: true, message: 'Command is ready.', changes: [], architecture }
}
