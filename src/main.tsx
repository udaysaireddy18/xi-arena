import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ArenaProvider } from './state/ArenaContext'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('Root element #root was not found in index.html')

createRoot(root).render(
  <StrictMode>
    <ArenaProvider>
      <App />
    </ArenaProvider>
  </StrictMode>,
)
