import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

const renderApp = () => {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
}

// Development only: `?demo=true` replays a recorded game (see src/demo). Vite replaces
// `import.meta.env.DEV` with `false` in production builds, which removes this branch and the demo code.
if (import.meta.env.DEV && new URLSearchParams(window.location.search).get('demo') === 'true') {
  import('./demo/install.jsx')
    .then(({ installDemoMode }) => installDemoMode())
    .catch(error => console.error('Demo mode failed to start:', error))
    .finally(renderApp)
} else {
  renderApp()
}

// Register a basic service worker for offline caching
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .catch(err => console.warn('SW registration failed:', err))
  })
}
