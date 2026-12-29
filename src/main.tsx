import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter-tight/wght.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import './index.css'
import App from './App.tsx'
import { projects } from './data/projects'
import { picture, ready } from './lib/boot'
import { installInteractions } from './ui'

// turns on the press pulse, toggle squash and magnetic buttons for the whole site
installInteractions()

// the fonts and the cards' pictures come first, then the fly in starts with everything there
const posters = projects.map(p => (p.media?.kind === 'video' ? p.media.poster : p.media?.src)).filter(src => src !== undefined)
await ready(["500 1em 'Inter Tight Variable'", "400 1em 'JetBrains Mono'"], posters.map(picture))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
