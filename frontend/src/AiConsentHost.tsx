import {useEffect,useRef,useState} from 'react'
import {aiConsentText} from '../../shared/aiConsent'
import {setAiConsentHost} from './aiConsent'
import {uiText as t,useUiLanguage} from './uiLanguage'

/** One dialog for the whole app, above any open sheet. */
export default function AiConsentHost({owner}:{owner:string}){
 useUiLanguage()
 const dialog=useRef<HTMLDialogElement>(null),answer=useRef<((agreed:boolean)=>void)|null>(null)
 const [open,setOpen]=useState(false)
 useEffect(()=>{
  setAiConsentHost({owner,ask:()=>new Promise(resolve=>{answer.current?.(false);answer.current=resolve;setOpen(true)})})
  return()=>{setAiConsentHost(null);answer.current?.(false);answer.current=null;setOpen(false)}
 },[owner])
 useEffect(()=>{if(open)dialog.current?.showModal();else dialog.current?.close()},[open])
 function finish(agreed:boolean){answer.current?.(agreed);answer.current=null;setOpen(false)}
 return <dialog ref={dialog} className="ai-consent" aria-labelledby="ai-consent-title" onCancel={event=>{event.preventDefault();finish(false)}}>
  <h2 id="ai-consent-title">{t(aiConsentText.title)}</h2><p>{t(aiConsentText.body)}</p><p className="form-note">{t(aiConsentText.note)} <a href="/about/privacy.html" target="_blank" rel="noreferrer">{t('プライバシーポリシー')}</a></p>
  <div className="actions"><button type="button" className="button button-primary" onClick={()=>finish(true)}>{t(aiConsentText.agree)}</button><button type="button" className="button button-secondary" onClick={()=>finish(false)}>{t(aiConsentText.decline)}</button></div>
 </dialog>
}
