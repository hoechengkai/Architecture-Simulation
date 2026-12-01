import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@xyflow/react/style.css'
import '@fontsource-variable/inter'
import './styles/app.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
