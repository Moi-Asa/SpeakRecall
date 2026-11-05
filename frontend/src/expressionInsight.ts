export type ExpressionInsight = {keyExpression:string;coreImage:string;usageNote:string;example?:string|null}
export type SavedExpressionInsight = ExpressionInsight & {english:string}
export function validInsight(value:unknown):ExpressionInsight|undefined {
 if(!value||typeof value!=="object")return
 const v=value as Record<string,unknown>
 for(const [key,max] of [["keyExpression",80],["coreImage",100],["usageNote",100]] as const){if(typeof v[key]!=="string"||!v[key].trim()||v[key].length>max)return}
 if(v.example!=null&&(typeof v.example!=="string"||!v.example.trim()||v.example.length>160))return
 return {keyExpression:v.keyExpression as string,coreImage:v.coreImage as string,usageNote:v.usageNote as string,...(typeof v.example==="string"?{example:v.example}:{})}
}
export function savedInsight(value:unknown,english:string):SavedExpressionInsight|undefined {
 const insight=validInsight(value)
 return insight&&typeof value==="object"&&value!==null&&"english" in value&&value.english===english?{...insight,english}:undefined
}
export function selectedInsight(option:{english:string;insight?:ExpressionInsight|null}|undefined,english:string):SavedExpressionInsight|undefined {
 const insight=validInsight(option?.insight)
 return insight&&option?.english===english?{...insight,english}:undefined
}
export function retainInsight<T extends {english:string;expressionInsight?:SavedExpressionInsight}>(materials:T,previous:unknown):T {
 const insight=savedInsight(materials.expressionInsight,materials.english)??savedInsight(previous,materials.english)
 const {expressionInsight: _discarded,...rest}=materials
 return {...rest,...(insight?{expressionInsight:insight}:{})} as T
}
