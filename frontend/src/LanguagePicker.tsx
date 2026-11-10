import {useUiLanguage} from './uiLanguage';
export default function LanguagePicker(){
 const {language,setLanguage}=useUiLanguage();
 return <fieldset className="ui-language"><legend>Language / 言語</legend>
  <button type="button" aria-pressed={language==='ja'} onClick={()=>setLanguage('ja')}>日本語</button>
  <button type="button" aria-pressed={language==='en'} onClick={()=>setLanguage('en')}>English</button>
 </fieldset>
}
