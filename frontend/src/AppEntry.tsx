import {lazy,Suspense} from 'react'
import App from './App'
import {browserConsentStorage,consentRoute} from './mcpConsentRoute'
const McpConsent=lazy(()=>import('./McpConsent'))
const requestId=consentRoute(window.location,browserConsentStorage())
export default function AppEntry(){
 return requestId?<Suspense fallback={<p role="status">SpeakRecall…</p>}><McpConsent requestId={requestId}/></Suspense>:<App/>
}
