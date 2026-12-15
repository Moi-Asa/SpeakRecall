// Replay successful synthetic generations through actual local save/read/practice code. No network.
import {readFileSync,writeFileSync} from 'node:fs'
import {savePhrase,readPhrases} from '../frontend/src/phraseStorage.ts'
import {createLesson} from '../frontend/src/practiceModel.ts'
import {selectedInsight} from '../frontend/src/expressionInsight.ts'
const name=process.argv[2]??'phrase-addition-30-20261105'
if(!/^[a-zA-Z0-9-]+$/.test(name))throw new Error('Invalid report name')
const directory=new URL(`../../exports/${name}/`,import.meta.url)
const source=JSON.parse(readFileSync(new URL('results.json',directory),'utf8'))
const results=[]
globalThis.fetch=()=>{throw new Error('Network forbidden during storage replay')}
for(const item of source.cases.filter(c=>c.status==='succeeded')){
 const map=new Map(),storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)}
 try{
  const m=item.materials,material={...m,practice_type:m.practiceType,target_structure:m.targetExpression,expressionInsight:selectedInsight(item.suggestions.main,item.english)}
  const saved=savePhrase(storage,{japanese:item.japanese,context:item.context,english:item.english,explanation:material.explanation,materials:material,source:'ai'})
  const [read]=readPhrases(storage),lesson=createLesson(read)
  if(read.id!==saved.id||lesson.manual||![4,5].includes(lesson.variations.length)||lesson.conversations.length!==2)throw Error('Saved lesson mismatch')
  if(JSON.stringify(read.materials.expressionInsight)!==JSON.stringify(material.expressionInsight))throw Error('Insight mismatch')
  results.push({id:item.id,status:'succeeded',applications:lesson.variations.length,conversations:lesson.conversations.length})
 }catch(error){results.push({id:item.id,status:'failed',reason:error.message})}
}
writeFileSync(new URL('storage-check.json',directory),JSON.stringify({scope:'Isolated in-memory storage; no real cards or network',results},null,2))
console.log(JSON.stringify({checked:results.length,passed:results.filter(r=>r.status==='succeeded').length,failed:results.filter(r=>r.status!=='succeeded')}))
