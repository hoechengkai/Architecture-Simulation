import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { AlertCircle, Check, Info, PanelLeftClose, PanelLeftOpen, Send, X } from 'lucide-react'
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
  if (entry.status === 'success') return <Check className="size-4 shrink-0 text-success" aria-hidden="true" />
  if (entry.status === 'error') return <AlertCircle className="size-4 shrink-0 text-danger" aria-hidden="true" />
  return <Info className="size-4 shrink-0 text-accent" aria-hidden="true" />
}

function HelpMessage({ message }: { message: string }) {
  return (
    <div className="grid gap-1.5 text-xs leading-relaxed text-text-2" aria-label="Available commands" aria-live="polite">
      {message.split('\n').filter(Boolean).map((line, index) => {
        if (index === 0) return <h3 className="mb-1 mt-0 text-sm font-semibold text-text" key={line}>{line}</h3>
        if (line.endsWith(':')) return <h4 className="mb-0 mt-2 text-[10px] font-semibold uppercase tracking-wide text-text-2" key={line}>{line.slice(0, -1)}</h4>
        const parts = line.split(/(`[^`]+`)/g)
        return (
          <p className="m-0" key={line}>
            {parts.map((part, partIndex) => part.startsWith('`') && part.endsWith('`')
              ? <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[11px] text-accent" key={`${part}-${partIndex}`}>{part.slice(1, -1)}</code>
              : part)}
          </p>
        )
      })}
    </div>
  )
}

export function ChatPanel({ onSimulate, onClearSimulation, mobileVisible, tabletDrawerOpen, desktopCommandsOpen, onClose, onToggleDesktopCommands }: {
  onSimulate: (architecture: Architecture) => void
  onClearSimulation: () => void
  mobileVisible: boolean
  tabletDrawerOpen: boolean
  desktopCommandsOpen: boolean
  onClose: () => void
  onToggleDesktopCommands: () => void
}) {
  const { state, dispatch } = useArchitecture()
  const [value, setValue] = useState('')
  const [errorPulse, setErrorPulse] = useState(0)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const historyRef = useRef<string[]>([])
  const historyIndex = useRef(-1)

  useEffect(() => {
    if (!errorPulse) return
    const timer = window.setTimeout(() => setErrorPulse(0), 2000)
    return () => window.clearTimeout(timer)
  }, [errorPulse])

  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.style.height = 'auto'
    input.style.height = `${Math.max(44, Math.min(input.scrollHeight, 192))}px`
  }, [value])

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
      if (parsed.ok && (parsed.command.kind === 'clear' || parsed.command.kind === 'reset') && line.outcome?.ok) onClearSimulation()
    })
    if (batch.lines.some((line) => line.state.chat.at(-1)?.status === 'error')) setErrorPulse((count) => count + 1)
    historyRef.current = [...historyRef.current, rawInput]
    historyIndex.current = -1
    setValue('')
    inputRef.current?.focus()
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

  if (!desktopCommandsOpen) {
    return (
      <aside className="hidden min-h-0 flex-col items-center border-r border-border bg-surface pt-3 min-[1024px]:flex" aria-label={copy.commandsHeading}>
        <button data-testid="commands-panel-toggle" className="grid size-10 place-items-center rounded-ui-sm text-text-2 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" type="button" aria-label={copy.openCommands} title={copy.openCommands} aria-expanded={false} onClick={onToggleDesktopCommands}>
          <PanelLeftOpen size={18} aria-hidden="true" />
        </button>
      </aside>
    )
  }

  return (
    <aside id="commands-panel" role="tabpanel" aria-label={copy.commandsHeading} aria-labelledby="chat-tab" className={'z-[1] flex min-h-0 min-w-0 flex-col border-r border-border bg-surface max-[767px]:border-r-0 max-[767px]:border-b ' + (mobileVisible ? '' : 'max-[767px]:hidden ') + (tabletDrawerOpen ? 'min-[768px]:max-[1023px]:absolute min-[768px]:max-[1023px]:inset-y-0 min-[768px]:max-[1023px]:left-0 min-[768px]:max-[1023px]:z-20 min-[768px]:max-[1023px]:w-[min(22rem,85vw)] min-[768px]:max-[1023px]:shadow-xl' : 'min-[768px]:max-[1023px]:hidden')}>
      <header className="flex items-center justify-between border-b border-border px-5 py-4 max-[767px]:px-4">
        <div>
          <p className="mb-1 mt-0 text-[10px] font-semibold uppercase tracking-[.1em] text-text-2">{copy.panelEyebrow}</p>
          <h2 className="m-0 text-lg font-semibold tracking-tight">{copy.commandsHeading}</h2>
        </div>
        <div className="flex items-center gap-2">
          {tabletDrawerOpen && <button className="grid size-9 place-items-center rounded-ui-sm text-text-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" type="button" aria-label={copy.closeCommands} onClick={onClose}><X size={17} aria-hidden="true" /></button>}
          <button data-testid="commands-panel-toggle" className="hidden size-9 place-items-center rounded-ui-sm text-text-2 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent min-[1024px]:grid" type="button" aria-label={copy.minimizeCommands} title={copy.minimizeCommands} aria-expanded={true} onClick={onToggleDesktopCommands}>
            <PanelLeftClose size={18} aria-hidden="true" />
          </button>
        </div>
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
              {state.chat.map((entry) => {
                const parsed = parseCommand(entry.input)
                const isHelp = parsed.ok && parsed.command.kind === 'help' && entry.status === 'info'
                return (
                <li className="rounded-ui-md border border-border bg-surface p-3" key={entry.id}>
                  <div className="mb-2 flex items-start gap-2">
                    <StatusMark entry={entry} />
                    <code className="min-w-0 break-words bg-transparent p-0 font-mono text-[11px] leading-relaxed text-text-2">{entry.input}</code>
                  </div>
                  {isHelp
                    ? <HelpMessage message={entry.message} />
                    : <p className={`m-0 text-[13px] leading-relaxed ${entry.status === 'error' ? 'text-danger' : 'text-text'}`} aria-live="polite">{entry.message}</p>}
                  {entry.changes.length > 0 && describeOutcome(entry.changes) !== entry.message && (
                    <div className="mt-2 border-t border-border pt-2">
                      <p className="mb-1 mt-0 text-[10px] font-semibold uppercase tracking-wide text-text-2">{copy.changesLabel}</p>
                      <p className="m-0 text-xs leading-relaxed text-text-2">{describeOutcome(entry.changes)}</p>
                    </div>
                  )}
                  {entry.suggestions && entry.suggestions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {entry.suggestions.map((suggestion) => (
                        <button
                          className="min-h-9 rounded-full border border-border bg-surface-2 px-2.5 text-[11px] font-medium text-text-2 hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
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
                )
              })}
            </ol>
          )}
        </div>

        <div className="border-t border-border p-4">
          <details className="mb-3">
            <summary className="cursor-pointer py-1 text-[11px] font-semibold text-text-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">{copy.commandExamplesLabel}</summary>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {EXAMPLE_COMMANDS.slice(0, 4).map((example) => (
                <button
                  className="min-h-9 rounded-full border border-border bg-surface px-2.5 text-[11px] text-text-2 hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  key={example}
                  type="button"
                  onClick={() => { setValue(example); inputRef.current?.focus() }}
                >
                  {example}
                </button>
              ))}
            </div>
          </details>
          <form onSubmit={submit}>
            <label className="mb-1.5 block text-xs font-semibold" htmlFor="command-input">{copy.commandLabel}</label>
            <div className={'relative rounded-ui-sm border bg-surface focus-within:ring-2 ' + (errorPulse ? 'border-danger focus-within:ring-danger/20' : 'border-border focus-within:border-accent focus-within:ring-accent/20')}>
              <textarea
                ref={inputRef}
                className="block min-h-11 max-h-48 w-full resize-none overflow-y-auto rounded-ui-sm bg-transparent px-3 py-2.5 pr-12 text-sm leading-5 text-text outline-none placeholder:text-text-2 focus:ring-0"
                id="command-input"
                name="command"
                placeholder={copy.commandPlaceholder}
                rows={1}
                value={value}
                onChange={(event) => { setValue(event.target.value); historyIndex.current = -1 }}
                onKeyDown={handleKeyDown}
              />
              <button
                className="absolute bottom-1.5 right-1.5 grid size-9 place-items-center rounded-ui-sm bg-accent text-white hover:bg-accent/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
                type="submit"
                aria-label={copy.submitCommand}
                disabled={!value.trim()}
              >
                <Send size={17} aria-hidden="true" />
              </button>
            </div>
          </form>
          <p className="mb-0 mt-2 text-[10px] text-text-2">{copy.commandHint}</p>
        </div>
      </div>
    </aside>
  )
}
