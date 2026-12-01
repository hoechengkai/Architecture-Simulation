import { describe, expect, it } from 'vitest'
import {
  addEdge,
  addNode,
  createSeedArchitecture,
  editDistance,
  findFreeSlot,
  normalizeKey,
  removeEdge,
  removeNode,
  renameNode,
  resolveNodeRef,
  validateLabel,
} from '../domain/architecture'
import { executeCommand } from '../domain/commands/execute'
import { parseCommand } from '../domain/commands/parse'

describe('architecture operations', () => {
  it('creates the seeded Internet to Web Server to Database chain', () => {
    const architecture = createSeedArchitecture()
    expect(architecture.nodes.map((node) => node.data.label)).toEqual(['Internet', 'Web Server', 'Database'])
    expect(architecture.edges.map((edge) => [edge.source, edge.target])).toEqual([
      ['node_internet', 'node_web_server'],
      ['node_web_server', 'node_database'],
    ])
  })

  it('normalizes labels and validates allowed characters and length', () => {
    expect(normalizeKey('  "Web   Server" ')).toBe('web server')
    expect(normalizeKey('Caches')).toBe('cache')
    expect(validateLabel('Cache 2')).toBeNull()
    expect(validateLabel('')).toMatch(/Enter a node name/)
    expect(validateLabel('Bad/Name')).toMatch(/Use letters/)
    expect(validateLabel('x'.repeat(41))).toMatch(/40 characters/)
  })

  it('finds the first unoccupied grid slot', () => {
    const architecture = createSeedArchitecture()
    expect(findFreeSlot([])).toEqual({ x: 64, y: 64 })
    expect(findFreeSlot(architecture.nodes)).toEqual({ x: 1024, y: 128 })
  })

  it('spaces the seeded architecture beyond the node width', () => {
    const nodes = createSeedArchitecture().nodes
    expect(nodes.map((node) => node.position.x)).toEqual([64, 384, 704])
    expect(nodes[1].position.x - nodes[0].position.x).toBeGreaterThan(208)
    expect(nodes[2].position.x - nodes[1].position.x).toBeGreaterThan(208)
  })

  it('adds unique nodes, numbers duplicates, and infers known types', () => {
    let architecture = createSeedArchitecture()
    const first = addNode(architecture, { label: 'cache' })
    expect(first.ok).toBe(true)
    if (!first.ok) return
    expect(first.architecture.nodes.at(-1)?.data).toEqual({ label: 'Cache', type: 'Cache' })
    architecture = first.architecture
    const second = addNode(architecture, { label: 'CACHE' })
    expect(second.ok).toBe(true)
    if (!second.ok) return
    expect(second.architecture.nodes.at(-1)?.data.label).toBe('Cache 2')
    expect(new Set(second.architecture.nodes.map((node) => node.id)).size).toBe(second.architecture.nodes.length)
  })

  it('adds directed edges and rejects self loops and duplicates', () => {
    const architecture = createSeedArchitecture()
    expect(addEdge(architecture, 'node_internet', 'node_web_server').ok).toBe(false)
    expect(addEdge(architecture, 'node_internet', 'node_internet')).toMatchObject({ ok: false, error: { code: 'selfLoop' } })
    const added = addEdge(architecture, 'node_database', 'node_internet')
    expect(added.ok).toBe(true)
    if (added.ok) {
      expect(added.architecture.edges.at(-1)).toMatchObject({ source: 'node_database', target: 'node_internet' })
    }
  })

  it('cascades node removal without leaving dangling edges', () => {
    const architecture = createSeedArchitecture()
    const removed = removeNode(architecture, 'node_web_server')
    expect(removed.ok).toBe(true)
    if (!removed.ok) return
    expect(removed.architecture.nodes.map((node) => node.id)).toEqual(['node_internet', 'node_database'])
    expect(removed.architecture.edges).toHaveLength(0)
    expect(removed.changes).toHaveLength(3)
  })

  it('removes either direction or only the requested direction', () => {
    const architecture = createSeedArchitecture()
    const reverse = addEdge(architecture, 'node_database', 'node_web_server')
    if (!reverse.ok) throw new Error('Expected reverse edge to be added')
    const oneDirection = removeEdge(reverse.architecture, 'node_web_server', 'node_database', { directed: true })
    expect(oneDirection.ok && oneDirection.architecture.edges).toHaveLength(2)
    const both = removeEdge(reverse.architecture, 'node_web_server', 'node_database', { directed: false })
    expect(both.ok && both.architecture.edges).toHaveLength(1)
  })

  it('renames a node and rejects duplicate labels', () => {
    const architecture = createSeedArchitecture()
    const renamed = renameNode(architecture, 'node_database', 'Primary Store')
    expect(renamed.ok && renamed.architecture.nodes[2].data.label).toBe('Primary Store')
    expect(renamed.ok && renamed.architecture.nodes[2].id).toBe('node_database')
    expect(renamed.ok && renamed.architecture.edges).toBe(architecture.edges)
    expect(renameNode(architecture, 'node_database', 'Internet')).toMatchObject({ ok: false, error: { code: 'invalidLabel' } })
  })

  it('resolves id, label, type, aliases, plural and unique prefixes', () => {
    const architecture = createSeedArchitecture()
    expect(resolveNodeRef('node_database', architecture.nodes)).toMatchObject({ kind: 'found', node: { id: 'node_database' } })
    expect(resolveNodeRef('web server', architecture.nodes)).toMatchObject({ kind: 'found', node: { id: 'node_web_server' } })
    expect(resolveNodeRef('db', architecture.nodes)).toMatchObject({ kind: 'found', node: { id: 'node_database' } })
    expect(resolveNodeRef('databases', architecture.nodes)).toMatchObject({ kind: 'found', node: { id: 'node_database' } })
    expect(resolveNodeRef('web s', architecture.nodes)).toMatchObject({ kind: 'found', node: { id: 'node_web_server' } })
  })

  it('returns typo suggestions without silently resolving the wrong node', () => {
    const architecture = createSeedArchitecture()
    expect(resolveNodeRef('Databse', architecture.nodes)).toMatchObject({ kind: 'notFound', suggestions: ['Database'] })
    const outcome = executeCommand(architecture, { kind: 'removeNode', ref: 'Databse' })
    expect(outcome.ok).toBe(false)
    expect(outcome.architecture).toBe(architecture)
    expect(outcome.message).toMatch(/Did you mean Database/)
  })

  it('reports ambiguous short references', () => {
    const architecture = createSeedArchitecture()
    const first = addNode(architecture, { label: 'Web Cache' })
    if (!first.ok) throw new Error('Expected node to be added')
    const second = addNode(first.architecture, { label: 'Web Proxy' })
    if (!second.ok) throw new Error('Expected node to be added')
    const withoutServer = second.architecture.nodes.filter((node) => node.id !== 'node_web_server')
    expect(resolveNodeRef('web', withoutServer).kind).toBe('ambiguous')
  })

  it('maintains unique IDs, labels and valid edge endpoints across operations', () => {
    let architecture = createSeedArchitecture()
    const add = addNode(architecture, { label: 'Queue' })
    if (!add.ok) throw new Error('Expected node to be added')
    architecture = add.architecture
    const connect = addEdge(architecture, 'node_database', architecture.nodes.at(-1)!.id)
    if (!connect.ok) throw new Error('Expected edge to be added')
    architecture = connect.architecture
    const remove = removeNode(architecture, 'node_web_server')
    if (!remove.ok) throw new Error('Expected node to be removed')
    architecture = remove.architecture
    expect(new Set(architecture.nodes.map((node) => node.id)).size).toBe(architecture.nodes.length)
    expect(new Set(architecture.edges.map((edge) => edge.id)).size).toBe(architecture.edges.length)
    expect(new Set(architecture.nodes.map((node) => node.data.label.toLowerCase())).size).toBe(architecture.nodes.length)
    expect(architecture.edges.every((edge) => architecture.nodes.some((node) => node.id === edge.source) && architecture.nodes.some((node) => node.id === edge.target))).toBe(true)
  })

  it('calculates edit distance', () => {
    expect(editDistance('databse', 'database')).toBe(1)
  })
})

describe('command parser', () => {
  it.each([
    ['add node Cache', { kind: 'addNode', label: 'Cache' }],
    ['add a database', { kind: 'addNode', label: 'database' }],
    ['create a Load Balancer', { kind: 'addNode', label: 'Load Balancer' }],
    ['new node "API Gateway"', { kind: 'addNode', label: 'API Gateway' }],
    ['add Cache as type Cache', { kind: 'addNode', label: 'Cache', type: 'Cache' }],
    ['connect Web Server to Database', { kind: 'addEdge', from: 'Web Server', to: 'Database' }],
    ['link Internet with Web Server', { kind: 'addEdge', from: 'Internet', to: 'Web Server' }],
    ['add edge from A to B', { kind: 'addEdge', from: 'A', to: 'B' }],
    ['add connection between A and B', { kind: 'addEdge', from: 'A', to: 'B' }],
    ['A -> B', { kind: 'addEdge', from: 'A', to: 'B' }],
    ['connect "Edge Router" to "Cache"', { kind: 'addEdge', from: 'Edge Router', to: 'Cache' }],
    ['remove node Cache', { kind: 'removeNode', ref: 'Cache' }],
    ['delete the database', { kind: 'removeNode', ref: 'database' }],
    ['drop Cache', { kind: 'removeNode', ref: 'Cache' }],
    ['remove link aggregator', { kind: 'removeNode', ref: 'link aggregator' }],
    ['disconnect Web Server from Database', { kind: 'removeEdge', from: 'Web Server', to: 'Database', directed: false }],
    ['remove edge from A to B', { kind: 'removeEdge', from: 'A', to: 'B', directed: true }],
    ['remove connection between A and B', { kind: 'removeEdge', from: 'A', to: 'B', directed: false }],
    ['unlink A and B', { kind: 'removeEdge', from: 'A', to: 'B', directed: false }],
    ['delete link A -> B', { kind: 'removeEdge', from: 'A', to: 'B', directed: true }],
    ['rename Cache to Redis Cache', { kind: 'renameNode', ref: 'Cache', label: 'Redis Cache' }],
    ['undo', { kind: 'undo' }],
    ['redo', { kind: 'redo' }],
    ['reset', { kind: 'reset' }],
    ['clear nodes', { kind: 'clear' }],
    ['help', { kind: 'help' }],
    ['simulate', { kind: 'simulate' }],
    ['run simulation', { kind: 'simulate' }],
    ['Please connect the Web Server to a Cache.', { kind: 'addEdge', from: 'Web Server', to: 'Cache' }],
  ])('parses %s', (input, command) => {
    expect(parseCommand(input)).toEqual({ ok: true, command })
  })

  it('does not interpret node labels containing edge keywords as edge commands', () => {
    expect(parseCommand('add edge router')).toEqual({ ok: true, command: { kind: 'addNode', label: 'edge router' } })
    expect(parseCommand('remove link aggregator')).toEqual({ ok: true, command: { kind: 'removeNode', ref: 'link aggregator' } })
  })

  it('normalizes whitespace, arrows, punctuation and multiple lines', async () => {
    const { normalizeInput, splitLines } = await import('../domain/commands/parse')
    expect(normalizeInput('  A   →   B. ')).toBe('A -> B')
    expect(splitLines('add node Cache\n\nconnect Web Server to Cache')).toHaveLength(2)
  })

  it('marks incomplete and unknown commands clearly', () => {
    expect(parseCommand('connect Web Server')).toMatchObject({ ok: false, reason: 'incomplete' })
    expect(parseCommand('turn the sky green')).toMatchObject({ ok: false, reason: 'unrecognized' })
    expect(parseCommand('   ')).toMatchObject({ ok: false, reason: 'empty' })
  })
})

describe('command execution', () => {
  it('applies add, connect, disconnect and remove commands with useful outcomes', () => {
    let architecture = createSeedArchitecture()
    const added = executeCommand(architecture, { kind: 'addNode', label: 'cache' })
    expect(added).toMatchObject({ ok: true, message: 'Added node Cache.' })
    architecture = added.architecture
    const connected = executeCommand(architecture, { kind: 'addEdge', from: 'Web Server', to: 'Cache' })
    expect(connected).toMatchObject({ ok: true, message: 'Connected Web Server to Cache.' })
    architecture = connected.architecture
    const disconnected = executeCommand(architecture, { kind: 'removeEdge', from: 'Cache', to: 'Web Server', directed: false })
    expect(disconnected).toMatchObject({ ok: true, message: 'Disconnected Web Server from Cache.' })
    architecture = disconnected.architecture
    const removed = executeCommand(architecture, { kind: 'removeNode', ref: 'Cache' })
    expect(removed).toMatchObject({ ok: true, message: 'Removed Cache.' })
    expect(removed.architecture.nodes.some((node) => node.data.label === 'Cache')).toBe(false)
  })

  it('numbers duplicate labels and prevents invalid changes', () => {
    const architecture = createSeedArchitecture()
    const first = executeCommand(architecture, { kind: 'addNode', label: 'Cache' })
    const duplicate = executeCommand(first.architecture, { kind: 'addNode', label: 'cache' })
    expect(duplicate.message).toBe('A node named Cache already exists. Added Cache 2.')
    const invalid = executeCommand(architecture, { kind: 'addNode', label: 'Bad/Name' })
    expect(invalid).toMatchObject({ ok: false, architecture, changes: [] })
  })

  it('leaves the architecture unchanged when node resolution fails', () => {
    const architecture = createSeedArchitecture()
    const result = executeCommand(architecture, { kind: 'addEdge', from: 'Web Server', to: 'Databse' })
    expect(result.ok).toBe(false)
    expect(result.architecture).toBe(architecture)
    expect(result.suggestions).toEqual(['Database'])
  })

  it('supports clear and reset utilities', () => {
    const architecture = createSeedArchitecture()
    expect(executeCommand(architecture, { kind: 'clear' }).architecture.nodes).toHaveLength(0)
    expect(executeCommand({ nodes: [], edges: [], version: 3 }, { kind: 'reset' }).architecture.nodes).toHaveLength(3)
  })

})
