import {CHATGPT_APP_URL,chatgptChatUrl,chatgptPrompt} from '../../shared/chatgptLink'
import {uiText as t,useUiLanguage} from './uiLanguage'
/** Opens ChatGPT in a new tab. The prompt is only a draft there; the learner sends it. */
export default function ChatGptLink({className,directory=false,compact=false}:{className?:string;directory?:boolean;compact?:boolean}){
 useUiLanguage()
 if(directory&&!CHATGPT_APP_URL)return null
 // Our own speech bubble and the plain name: OpenAI's logo needs permission.
 if(compact)return <a className="chatgpt-chip" aria-label={t('ChatGPTで話す')} href={chatgptChatUrl(t(chatgptPrompt()))} target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20.2 5.5 16A7.7 7.2 0 1 1 9.2 18.6Z"/><path strokeWidth="2.4" d="M8.6 11.7h.01M12 11.7h.01M15.4 11.7h.01"/></svg>ChatGPT</a>
 return <a className={className} href={directory?CHATGPT_APP_URL:chatgptChatUrl(t(chatgptPrompt()))} target="_blank" rel="noopener noreferrer">{t(directory?'ChatGPTにSpeakRecallを追加':'ChatGPTで話す')}<span aria-hidden="true">↗</span></a>
}
