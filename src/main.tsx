import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.tsx'
import { setRegistration } from './lib/updates'

registerSW({
  immediate: true,
  onRegisteredSW: (_url, registration) => setRegistration(registration),
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
