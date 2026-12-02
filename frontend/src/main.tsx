import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import AppEntry from './AppEntry'
import { rememberSignupSource } from './signupSource.ts'

// Before sign-in redirects replace the address, keep the campaign link the visitor arrived with.
rememberSignupSource(localStorage, location.href)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppEntry />
  </StrictMode>,
)

