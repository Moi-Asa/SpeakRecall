import {uiText as t,useUiLanguage} from "./uiLanguage";
import type {LearningChoice,ClassificationProposal} from './api'
type Props={value:LearningChoice;onChange:(value:LearningChoice)=>void;proposal?:ClassificationProposal;disabled?:boolean}
export default function LearningChoiceEditor({value,onChange,proposal,disabled}:Props){
 useUiLanguage();
 return <fieldset className="learning-choice" disabled={disabled}><legend>{t("どう使えるようになりたい？")}</legend>
 {proposal&&<div className="phrase-source"><h2>{t("AIの提案")}</h2><p>{proposal.explanation}</p><h2>{t("使い方の例")}</h2><p lang="en">{proposal.example}</p></div>}
 <div className="rating-group">{([{type:'reaction',label:t("そのまま使う表現"),example:'No way!'}, {type:'pattern',label:t("一部を入れ替えて使う型"),example:'I believe it was 〇〇'}, {type:'vocabulary',label:t("単語・熟語を覚える"),example:'reluctant'}] as const).map(item=><label className="rating-option" key={item.type}><input type="radio" name="learning-choice" checked={value.practiceType===item.type} onChange={()=>onChange({...value,practiceType:item.type,replaceablePart:item.type==='reaction'?'':value.replaceablePart})}/><span><strong>{t(item.label)}</strong><small>{item.example}</small></span></label>)}</div>
 <div className="field"><label htmlFor="learning-target">{t("学習する構文・表現")}</label><input id="learning-target" value={value.targetExpression} maxLength={500} required onChange={e=>onChange({...value,targetExpression:e.target.value})}/></div>
 {value.practiceType==='pattern'&&<div className="field"><label htmlFor="learning-slot">{t("入れ替える部分")}</label><input id="learning-slot" value={value.replaceablePart} maxLength={500} required placeholder={t("例：何だったと考えているかを表す部分")} onChange={e=>onChange({...value,replaceablePart:e.target.value})}/></div>}
 <p className="form-note">{t("分類は表現の性質を示す目安です。応用問題は分類に固定せず、自然な変形・続き・別の場面を選びます。")}</p>
 </fieldset>
}
