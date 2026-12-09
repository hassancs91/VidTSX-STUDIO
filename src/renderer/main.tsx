import { createRoot } from 'react-dom/client'
import './styles/global.css'
import { App } from './App'
import { installGlobalErrorHooks } from './utils/global-error-hooks'
import { installStrayFileDropGuard } from './utils/stray-file-drop'
import { installSpike0Harness } from './spike0-harness'
import { installPageCloseRoute } from './utils/page-close-route'
import { createRendererLogger } from './utils/logger'

installGlobalErrorHooks()
installStrayFileDropGuard()
installSpike0Harness()
// window.close() closes like the window's X: close to the tray, the quit question (T143).
installPageCloseRoute(window, () => window.api.backgroundWindowClose(), (message) =>
  createRendererLogger('Window').warn('The page could not close its window', { reason: message }),
)

createRoot(document.getElementById('root')!).render(<App />)

document.getElementById('loading-screen')?.remove()
