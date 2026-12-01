import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { AlertCircle, Check, Info, Send } from 'lucide-react'
import { describeOutcome } from '../domain/commands/execute'
import { EXAMPLE_COMMANDS, parseCommand } from '../domain/commands/parse'
import { processCommandBatch, useArchitecture } from '../state'
import { copy } from '../copy'
import type { Architecture, ChatEntry } from '../types'

function suggestedCommand(entry: ChatEntry, suggestion: string): string {
  if (/^(?:add|connect|link|remove|delete|drop|disconnect|unlink|rename|run|simulate|help|undo|redo|reset|clear)\b/i.test(suggestion)) return suggestion
  const missing = entry.message.match(/No node named (.+?)(?:\. Did you mean|\.$)/i)?.[1]
  const ambiguous = entry.message.match(/More than one node matches (.+?)\. Choose/i)?.[1]
  const reference = missing ?? ambiguous
  if (!reference) return suggestion
  const escaped = reference.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return entry.input.replace(new RegExp(escaped, 'i'), suggestion)
}

function StatusMark({ entry }: { entry: ChatEntry }) {
  if (entry.status === 'success') return <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
  if (entry.status === 'error') return <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
  return <Info className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
}

export function ChatPanel({ onSimulate }: { onSimulate: (architecture: Architecture) => void }) {
  const { state, dispatch } = useArchitecture()
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const historyRef = useRef<string[]>([])
  const historyIndex = useRef(-1)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const rawInput = value.trim()
    if (!rawInput) return
    const lines = rawInput.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
    const batch = processCommandBatch(rawInput, state, (_input, index) => ({ id: `preview-${index}`, at: index }))
    dispatch({
      type: 'batch/process',
      input: rawInput,
      meta: lines.map((_, index) => ({
        id: globalThis.crypto?.randomUUID?.() ?? `chat_${Date.now()}_${index}_${Math.random().toString(36).slice(2)}`,
        at: Date.now() + index,
      })),
    })
    batch.lines.forEach((line) => {
      const parsed = parseCommand(line.input)
      if (parsed.ok && parsed.command.kind === 'simulate' && line.outcome?.ok) onSimulate(line.state.present)
    })
    historyRef.current = [...historyRef.current, rawInput]
    historyIndex.current = -1
    setValue('')
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
      return
    }
    if (value.includes('\n') || !['ArrowUp', 'ArrowDown'].includes(event.key)) return
    if (!historyRef.current.length) return
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      historyIndex.current = Math.min(historyRef.current.length - 1, historyIndex.current + 1)
      setValue(historyRef.current[historyRef.current.length - 1 - historyIndex.current] ?? '')
    }
    if (event.key === 'ArrowDown' && historyIndex.current >= 0) {
      event.preventDefault()
      historyIndex.current -= 1
      setValue(historyIndex.current < 0 ? '' : historyRef.current[historyRef.current.length - 1 - historyIndex.current] ?? '')
    }
  }

  function chooseSuggestion(entry: ChatEntry, suggestion: string) {
    setValue(suggestedCommand(entry, suggestion))
    inputRef.current?.focus()
  }

  return (
    <aside className="z-[1] flex min-h-0 flex-col border-r border-border bg-surface max-[767px]:border-r-0 max-[767px]:border-b">
      <header className="flex items-center justify-between border-b border-border px-5 py-4 max-[767px]:px-4">
        <div>
          <p className="mb-1 mt-0 text-[10px] font-semibold uppercase tracking-[.1em] text-text-muted">{copy.panelEyebrow}</p>
          <h2 className="m-0 text-lg font-semibold tracking-tight">{copy.commandsHeading}</h2>
        </div>
        <span className="grid size-[26px] place-items-center rounded-ui-sm border border-border text-xs tabular-nums text-text-2">{state.present.nodes.length}</span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="min-h-0 flex-1 overflow-y-auto p-4" role="log" aria-label={copy.commandHistoryLabel} aria-live="polite" aria-relevant="additions text">
          {state.chat.length === 0 ? (
            <div className="grid justify-items-start gap-2 rounded-ui-md border border-border bg-surface p-4">
              <span className="text-text-2" aria-hidden="true"><Info size={16} /></span>
              <h3 className="m-0 text-[13px] font-semibold">{copy.historyEmptyTitle}</h3>
              <p className="m-0 text-xs leading-relaxed text-text-2">{copy.historyEmptyBody}</p>
            </div>
          ) : (
            <ol className="m-0 grid list-none gap-3 p-0">
              {state.chat.map((entry) => (
                <li className="rounded-ui-md border border-border bg-surface p-3" key={entry.id}>
                  <div className="mb-2 flex items-start gap-2">
                    <StatusMark entry={entry} />
                    <code className="min-w-0 break-words bg-transparent p-0 font-mono text-[11px] leading-relaxed text-text-2">{entry.input}</code>
                  </div>
                  <p className={`m-0 text-[13px] leading-relaxed ${entry.status === 'error' ? 'text-danger' : 'text-text'}`} aria-live="polite">{entry.message}</p>
                  {entry.changes.length > 0 && describeOutcome(entry.changes) !== entry.message && (
                    <div className="mt-2 border-t border-border pt-2">
                      <p className="mb-1 mt-0 text-[10px] font-semibold uppercase tracking-wide text-text-muted">{copy.changesLabel}</p>
                      <p className="m-0 text-xs leading-relaxed text-text-2">{describeOutcome(entry.changes)}</p>
                    </div>
                  )}
                  {entry.suggestions && entry.suggestions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {entry.suggestions.map((suggestion) => (
                        <button
                          className="min-h-8 rounded-full border border-border bg-surface-2 px-2.5 text-[11px] font-medium text-text-2 hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                          key={suggestion}
                          type="button"
                          onClick={() => chooseSuggestion(entry, suggestion)}
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="border-t border-border p-4">
          <p className="mb-2 mt-0 text-[11px] font-semibold text-text-2">{copy.commandExamplesLabel}</p>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {EXAMPLE_COMMANDS.slice(0, 4).map((example) => (
              <button
                className="min-h-8 rounded-full border border-border bg-surface px-2.5 text-[11px] text-text-2 hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                key={example}
                type="button"
                onClick={() => { setValue(example); inputRef.current?.focus() }}
              >
                {example}
              </button>
            ))}
          </div>
          <form className="grid grid-cols-[minmax(0,1fr)_44px] items-end gap-2" onSubmit={submit}>
            <div className="min-w-0">
              <label className="mb-1.5 block text-xs font-semibold" htmlFor="command-input">{copy.commandLabel}</label>
              <textarea
                ref={inputRef}
                className="min-h-12 w-full resize-y rounded-ui-sm border border-border bg-surface px-3 py-2.5 text-base text-text outline-none placeholder:text-text-muted focus:border-accent focus:ring-2 focus:ring-accent/20"
                id="command-input"
                name="command"
                placeholder={copy.commandPlaceholder}
                rows={2}
                value={value}
                onChange={(event) => { setValue(event.target.value); historyIndex.current = -1 }}
                onKeyDown={handleKeyDown}
              />
            </div>
            <button
              className="grid size-11 place-items-center rounded-ui-sm bg-accent text-white hover:bg-accent/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
              type="submit"
              aria-label={copy.submitCommand}
              disabled={!value.trim()}
            >
              <Send size={17} aria-hidden="true" />
            </button>
          </form>
          <p className="mb-0 mt-2 text-[10px] text-text-muted">{copy.commandHint}</p>
        </div>
      </div>
    </aside>
  )
}
