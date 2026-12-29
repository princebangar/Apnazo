import { BrowserRouter, HashRouter } from 'react-router-dom'
import { Toaster, toast } from 'sonner'
import { StrictMode } from 'react'
import { Provider as ReduxProvider } from 'react-redux'
import { store } from './store'
import { SettingsProvider } from '../modules/Taxi/shared/context/SettingsContext'
import ConfirmHost from '../core/components/confirm/ConfirmHost'

// One failure often fails several requests at once, each with the same words: show that error once, not stacked.
const showError = toast.error
toast.error = (message, options) =>
  showError(message, typeof message === 'string' ? { id: message, ...options } : options)

function shouldUseHashRouter() {
  if (typeof window === 'undefined') return false

  const protocol = String(window.location?.protocol || '').toLowerCase()
  const userAgent = String(window.navigator?.userAgent || '').toLowerCase()

  return (
    Boolean(window.flutter_inappwebview) ||
    Boolean(window.ReactNativeWebView) ||
    protocol === 'file:' ||
    userAgent.includes(' wv') ||
    userAgent.includes('; wv')
  )
}

export function AppProviders({ children }) {
  const Router = shouldUseHashRouter() ? HashRouter : BrowserRouter

  return (
    <StrictMode>
      <ReduxProvider store={store}>
        <Router>
          <SettingsProvider>
            {children}
          </SettingsProvider>
          <Toaster position="top-right" richColors offset="24px" closeButton />
          <ConfirmHost />
        </Router>
      </ReduxProvider>
    </StrictMode>
  )
}

