import {hintText,type HintId} from '../../shared/contextHints';
import {useContextHint} from './contextHints';
import {uiText as t} from './uiLanguage';
export default function ContextHint({id,enabled=true}:{id:HintId;enabled?:boolean}){
 const hint=useContextHint(id,enabled);return hint.visible?<aside className="context-hint"><p role="status">{t(hintText[id])}</p><button type="button" onClick={hint.dismiss} aria-label={t('ヒントを閉じる')}>×</button></aside>:null;
}
