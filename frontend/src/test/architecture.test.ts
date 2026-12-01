import { describe, expect, it } from 'vitest'
import { createSeedArchitecture, normalizeKey } from '../domain/architecture'

describe('architecture seed', () => {
  it('creates a valid seeded architecture', () => {
    const architecture = createSeedArchitecture()
    expect(architecture.nodes).toHaveLength(3)
    expect(architecture.edges).toHaveLength(2)
  })

  it('normalizes labels', () => {
    expect(normalizeKey('  Web   Server ')).toBe('web server')
  })
})
