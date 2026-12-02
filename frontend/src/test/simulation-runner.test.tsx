import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { AppProvider } from '../state'
import { useSimulationRunner } from '../hooks/useSimulationRunner'
import { createSeedArchitecture } from '../domain/architecture'

describe('simulation runner', () => {
  it('aborts an in-flight request when cancelled and returns to idle', async () => {
    const captured: { requestSignal: AbortSignal | null } = {
      requestSignal: null,
    }

    vi.stubGlobal(
      'fetch',
      vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
        captured.requestSignal = init?.signal ?? null

        return new Promise<Response>((_resolve, reject) => {
          captured.requestSignal?.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true },
          )
        })
      }),
    )

    const wrapper = ({ children }: { children: ReactNode }) => (
      <AppProvider>{children}</AppProvider>
    )
    const { result } = renderHook(() => useSimulationRunner(), { wrapper })

    act(() => {
      void result.current.run(createSeedArchitecture())
    })

    await waitFor(() => expect(captured.requestSignal).not.toBeNull())
    expect(result.current.state.phase).toBe('submitting')

    act(() => result.current.cancel())

    expect(captured.requestSignal?.aborted).toBe(true)
    expect(result.current.state).toEqual({ phase: 'idle' })

    vi.unstubAllGlobals()
  })
})
