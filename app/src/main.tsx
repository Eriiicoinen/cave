import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/fraunces'
import './index.css'
import './screens.css'
import App from './App.tsx'

// Thème choisi dans Réglages (auto = suit le téléphone)
try {
  const t = localStorage.getItem('cave.theme')
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t
} catch { /* stockage bloqué */ }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
