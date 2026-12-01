import { AppProvider } from './state'

export default function App() {
  return (
    <AppProvider>
      <main className="app-shell">
        <header className="top-bar">
          <h1>Architecture simulator</h1>
        </header>
        <section className="workspace">
          <aside className="chat-panel">
            <h2>Commands</h2>
            <p>The application scaffold is ready.</p>
          </aside>
          <div className="canvas-panel" aria-label="Architecture canvas">
            <p>Canvas</p>
          </div>
        </section>
      </main>
    </AppProvider>
  )
}
