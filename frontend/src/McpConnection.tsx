import {useState} from 'react'
import {sessionHeaders} from './session'
import {uiText as t} from './uiLanguage'
export default function McpConnection(){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('')
 if(import.meta.env.VITE_MCP_ENABLED!=='true')return null
 async function disconnect(){
  setBusy(true);setMessage('')
  try{
   const base=(import.meta.env.VITE_API_BASE_URL||'http://127.0.0.1:8000').replace(/\/$/,'')
   const response=await fetch(base+'/api/v1/mcp/disconnect',{method:'POST',headers:await sessionHeaders()})
   if(!response.ok)throw new Error()
   setMessage('ChatGPTとの接続を解除しました。')
  }catch{setMessage('接続を解除できませんでした。もう一度お試しください。')}
  finally{setBusy(false)}
 }
 return <div><button type="button" className="text-button" disabled={busy} onClick={()=>void disconnect()}>{t('ChatGPTとの接続を解除')}</button>{message&&<p role="status" className="form-note">{t(message)}</p>}</div>
}
