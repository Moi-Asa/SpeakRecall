import {validInsight} from './expressionInsight'
export default function ExpressionInsight({value}:{value:unknown}){
 const insight=validInsight(value)
 if(!insight)return null
 return <details className="expression-insight"><summary>Why this expression? / コアイメージ</summary><div className="phrase-source"><h2 lang="en">{insight.keyExpression}</h2><p>{insight.coreImage}</p><p>{insight.usageNote}</p>{insight.example&&<p lang="en">{insight.example}</p>}</div></details>
}
