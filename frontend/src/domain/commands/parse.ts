import type { Command, ParseResult } from '../../types'

type GrammarRule = {
  intent: Command['kind']
  patterns: RegExp[]
  example: string
  build: (match: RegExpMatchArray) => Command
}

export function normalizeInput(raw: string): string {
  return raw.trim().replace(/[→➜]/g, '->').replace(/\s+/g, ' ').replace(/[.!?]+$/, '').trim()
}

export function splitLines(raw: string): string[] {
  return raw.split(/\r?\n/).map(normalizeInput).filter(Boolean)
}

function mapOutsideQuotes(value: string, transform: (part: string) => string): string {
  return value.split(/("[^"]*"|'[^']*')/g).map((part, index) => index % 2 === 1 ? part : transform(part)).join('')
}

export function stripFiller(text: string): string {
  return mapOutsideQuotes(text, (part) => part
    .replace(/\b(?:please|can you|could you|would you|the|a|an)\b/gi, ' ')
    .replace(/\s+/g, ' ')).trim()
}

function stripRequestPrefix(text: string): string {
  return text.replace(/^(?:(?:please|can you|could you|would you)\s+)+/i, '').trim()
}

function cleanEndpoint(value: string): string {
  const cleaned = value.trim()
    .replace(/^(?:from|between)\s+/i, '')
    .replace(/^(?:the|an)\s+/i, '')
    .replace(/^a\s+(?=\S)/i, '')
    .replace(/\s+(?:please|thanks)$/i, '').trim()
  const quoted = cleaned.match(/^(?:"([^"]+)"|'([^']+)')$/)
  return quoted ? (quoted[1] ?? quoted[2]).trim() : cleaned
}

export function splitEndpoints(input: string): [string, string] | null {
  const text = input.trim()
  let quote: '"' | "'" | null = null
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if ((char === '"' || char === "'") && (!quote || quote === char)) {
      quote = quote ? null : char
      continue
    }
    if (quote) continue
    const remaining = text.slice(index)
    const separator = remaining.match(/^(->|\s+(?:to|and|with|from)\s+)/i)
    if (!separator) continue
    const left = cleanEndpoint(text.slice(0, index))
    const right = cleanEndpoint(text.slice(index + separator[0].length))
    return left && right ? [left, right] : null
  }
  return null
}

const commandRule = (intent: Command['kind'], pattern: RegExp, example: string, build: GrammarRule['build']): GrammarRule => ({ intent, patterns: [pattern], example, build })

export const GRAMMAR: GrammarRule[] = [
  commandRule('undo', /^(?:undo|undo last command)$/i, 'undo', () => ({ kind: 'undo' })),
  commandRule('redo', /^redo$/i, 'redo', () => ({ kind: 'redo' })),
  commandRule('reset', /^(?:reset|reset architecture)$/i, 'reset', () => ({ kind: 'reset' })),
  commandRule('clearHistory', /^clear history$/i, 'clear history', () => ({ kind: 'clearHistory' })),
  commandRule('clear', /^clear nodes$/i, 'clear nodes', () => ({ kind: 'clear' })),
  commandRule('help', /^(?:help|what can I say)$/i, 'help', () => ({ kind: 'help' })),
  commandRule('simulate', /^(?:simulate|run simulation|start simulation)$/i, 'run simulation', () => ({ kind: 'simulate' })),
  commandRule('removeEdge', /^(?:disconnect|unlink)\s+.+$|^(?:remove|delete)\s+(?:the\s+)?(?:edge|connection|link)\s+.+(?:->|\s+(?:to|and|with|from)\s+).+$/i, 'disconnect Web Server from Database', (match) => {
    const rest = match[0].replace(/^(?:disconnect|unlink)\s+/i, '').replace(/^(?:remove|delete)\s+(?:the\s+)?(?:edge|connection|link)\s+/i, '')
    const split = splitEndpoints(rest)
    const directed = /->|^from\s+.+\s+to\s+/i.test(rest)
    return split ? { kind: 'removeEdge', from: split[0], to: split[1], directed } : { kind: 'removeEdge', from: '', to: '', directed }
  }),
  commandRule('addEdge', /^(?:connect|link)(?:\s+(?:edge|connection))?\s+.+(?:->|\s+(?:to|and|with)\s+).+$|^add\s+(?:edge|connection|link)\s+.+(?:->|\s+(?:to|and|with)\s+).+$/i, 'connect Web Server to Database', (match) => {
    const rest = match[0].replace(/^(?:connect|link)(?:\s+(?:edge|connection))?\s+/i, '').replace(/^add\s+(?:edge|connection|link)\s+/i, '')
    const split = splitEndpoints(rest)
    return split ? { kind: 'addEdge', from: split[0], to: split[1] } : { kind: 'addEdge', from: '', to: '' }
  }),
  commandRule('removeNode', /^(?:remove|delete|drop)\s+.+$/i, 'remove node Cache', (match) => ({
    kind: 'removeNode', ref: cleanEndpoint(match[0].replace(/^(?:remove|delete|drop)\s+(?:node\s+)?/i, '')),
  })),
  commandRule('addNode', /^(?:add|create|new)\s+.+$/i, 'add node Cache', (match) => {
    let rest = match[0].replace(/^(?:add|create|new)\s+(?:node\s+)?/i, '')
    const typeMatch = rest.match(/\s+as\s+type\s+(.+)$/i)
    const type = typeMatch ? cleanEndpoint(typeMatch[1]) : undefined
    if (typeMatch) rest = rest.slice(0, typeMatch.index)
    const label = cleanEndpoint(rest)
    return { kind: 'addNode', label, ...(type ? { type } : {}) }
  }),
  commandRule('renameNode', /^(?:rename|rename node)\s+.+\s+to\s+.+$/i, 'rename Cache to Redis Cache', (match) => {
    const rest = match[0].replace(/^rename(?:\s+node)?\s+/i, '')
    const split = splitEndpoints(rest)
    return split ? { kind: 'renameNode', ref: split[0], label: split[1] } : { kind: 'renameNode', ref: '', label: '' }
  }),
  commandRule('addEdge', /^.+->.+$/, 'Web Server -> Database', (match) => {
    const split = splitEndpoints(match[0])
    return split ? { kind: 'addEdge', from: split[0], to: split[1] } : { kind: 'addEdge', from: '', to: '' }
  }),
]

export const EXAMPLE_COMMANDS = (['addNode', 'addEdge', 'removeNode', 'removeEdge', 'renameNode', 'simulate', 'help'] as const)
  .map((kind) => GRAMMAR.find((rule) => rule.intent === kind)?.example)
  .filter((example): example is string => Boolean(example))

function incompleteHint(text: string): string | undefined {
  if (/^(?:connect|link|add\s+(?:edge|connection|link)|disconnect|unlink|remove\s+(?:edge|connection|link))\b/i.test(text)) {
    return 'Say which nodes to connect, for example connect Web Server to Database.'
  }
  return undefined
}

export function parseCommand(raw: string): ParseResult {
  const text = normalizeInput(stripRequestPrefix(normalizeInput(raw)))
  if (!text) return { ok: false, reason: 'empty' }
  for (const rule of GRAMMAR) {
    for (const pattern of rule.patterns) {
      const match = text.match(pattern)
      if (match) {
        const command = rule.build(match)
        if ((command.kind === 'addEdge' || command.kind === 'removeEdge') && (!command.from || !command.to)) break
        if (command.kind === 'renameNode' && (!command.ref || !command.label)) break
        if (command.kind === 'addNode' && !command.label) break
        if (command.kind === 'removeNode' && !command.ref) break
        return { ok: true, command }
      }
    }
  }
  const hint = incompleteHint(text)
  return hint
    ? { ok: false, reason: 'incomplete', hint }
    : { ok: false, reason: 'unrecognized', hint: 'That command was not recognized. Type help to see what is supported.' }
}

export function helpText(): string {
  return [
    'Architecture commands',
    'Nodes:',
    '`add node <name>` Add a node.',
    '`add node <name> as type <type>` Add a node with a type.',
    '`remove node <name>` Remove a node and its connections.',
    '`rename <current name> to <new name>` Rename a node.',
    '',
    'Connections:',
    '`connect <source> to <target>` Connect two nodes.',
    '`disconnect <source> from <target>` Remove a connection.',
    'You can also connect nodes with `<source> -> <target>`.',
    '',
    'Simulation:',
    '`simulate` or `run simulation` Run the simulation.',
    '',
    'History and utility:',
    '`undo` Restore the previous architecture command.',
    '`redo` Reapply the last undone command.',
    '`clear nodes` Remove all nodes and connections.',
    '`clear history` Remove previous command entries without changing the architecture or undo history.',
    '`reset` Restore the starter architecture.',
    '`help` Show this command list.',
    '',
    'Replace placeholders in `<angle brackets>` with your values. Put quotes around names that contain spaces, for example `"Web Server"`.',
  ].join('\n')
}
