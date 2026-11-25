import {CHATGPT_APP_URL,chatgptChatUrl,chatgptPrompt} from '../../shared/chatgptLink'
import {uiText as t,useUiLanguage} from './uiLanguage'
/** Opens ChatGPT in a new tab. The prompt is only a draft there; the learner sends it. */
export default function ChatGptLink({className,directory=false}:{className?:string;directory?:boolean}){
 useUiLanguage()
 if(directory&&!CHATGPT_APP_URL)return null
 return <a className={className} href={directory?CHATGPT_APP_URL:chatgptChatUrl(t(chatgptPrompt()))} target="_blank" rel="noopener noreferrer">{t(directory?'ChatGPTにSpeakRecallを追加':'ChatGPTで話す')}<span aria-hidden="true">↗</span></a>
}
