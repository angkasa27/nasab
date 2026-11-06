import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ReactFlowProvider } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './i18n'
import './styles.css'
import { App } from './App'
import { UIProvider } from './components/ui'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <UIProvider>
      <ReactFlowProvider>
        <App />
      </ReactFlowProvider>
    </UIProvider>
  </StrictMode>,
)
