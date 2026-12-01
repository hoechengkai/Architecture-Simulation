export type ParseResult = { ok: true; command: import('../../types').Command } | { ok: false; reason: 'empty' | 'unrecognized' | 'incomplete'; hint?: string }

export function normalizeInput(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').replace(/[.!]+$/, '')
}

export function splitLines(raw: string): string[] {
  return raw.split(/\r?\n/).map(normalizeInput).filter(Boolean)
}

export function parseCommand(raw: string): ParseResult {
  const text = normalizeInput(raw)
  if (!text) return { ok: false, reason: 'empty' }
  if (/^help$/i.test(text)) return { ok: true, command: { kind: 'help' } }
  if (/^simulate$|^run simulation$/i.test(text)) return { ok: true, command: { kind: 'simulate' } }
  return { ok: false, reason: 'unrecognized', hint: 'Type help to see what is supported.' }
}

export function helpText(): string {
  return 'Add node, connect nodes, remove nodes or edges, and run a simulation.'
}

export const EXAMPLE_COMMANDS = ['add node Cache', 'connect Web Server to Cache', 'run simulation', 'help']
