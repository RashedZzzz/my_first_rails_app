import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { game } from './ui/store'
import './ui/style.css'
import './ui/exec.css'
import './ui/more.css'
Object.assign(window, { __game: game }) // used by the automated checks
createRoot(document.getElementById('root')!).render(<App />)
