import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { AppProvider } from '../state'
import { useSimulationRunner } from '../hooks/useSimulationRunner'
import { createSeedArchitecture } from '../domain/architecture'

describe('simulation runner', () => {
  it('aborts an in-flight request when cancelled and returns to idle', async () => {
    let requestSignal: AbortSignal | null = null
    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      requestSignal = init?.signal ?? null
      return new Promise<Response>((_resolve, reject) => {
        requestSignal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true })
      })
    }))
    const wrapper = ({ children }: { children: ReactNode }) => <AppProvider>{children}</AppProvider>
    const { result } = renderHook(() => useSimulationRunner(), { wrapper })

    act(() => { void result.current.run(createSeedArchitecture()) })
    await waitFor(() => expect(requestSignal).not.toBeNull())
    expect(result.current.state.phase).toBe('submitting')

    act(() => result.current.cancel())
    expect(requestSignal?.aborted).toBe(true)
    expect(result.current.state).toEqual({ phase: 'idle' })
    vi.unstubAllGlobals()
  })
})
