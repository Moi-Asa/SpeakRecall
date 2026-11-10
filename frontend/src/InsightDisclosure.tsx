import {uiText as t,useUiLanguage} from "./uiLanguage";
import Disclosure from './Disclosure'
import {validInsight} from './expressionInsight'
export default function ExpressionInsight({value}:{value:unknown}){
 useUiLanguage();
 const insight=validInsight(value)
 if(!insight)return null
 return <Disclosure title={t("コアイメージ")}><div className="phrase-source"><h2 lang="en">{insight.keyExpression}</h2><p>{insight.coreImage}</p><p>{insight.usageNote}</p>{insight.example&&<p lang="en">{insight.example}</p>}</div></Disclosure>
}
