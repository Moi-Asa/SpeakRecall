// No network or real browser storage: replay generated outputs through app save/read/lesson code.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {savePhrase,readPhrases} from '../frontend/src/phraseStorage.ts'
import {createLesson} from '../frontend/src/practiceModel.ts'
import {wireMaterials} from '../frontend/src/cloudApi.ts'
const name=process.argv[2]??'material-cost-comparison-20261109'
if(!/^[a-zA-Z0-9-]+$/.test(name))throw Error('Invalid experiment name')
const directory=new URL(`../../exports/${name}/`,import.meta.url)
const source=JSON.parse(readFileSync(new URL('results.json',directory),'utf8'))
globalThis.fetch=()=>{throw Error('Network forbidden')}
const results=[]
for(const row of source.cases.filter(item=>item.status==='succeeded')){
 const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)}
 try{
  const material={...row.materials,practice_type:row.materials.practiceType,target_structure:row.materials.targetExpression}
  const card=savePhrase(storage,{japanese:row.japanese,context:row.context,english:row.english,explanation:material.explanation,materials:material,source:'ai'})
  const read=readPhrases(storage)[0],lesson=createLesson(read),wire=wireMaterials(read.materials)
  assert.equal(read.id,card.id);assert.equal(read.english,row.english);assert.equal(lesson.manual,false)
  assert.equal(lesson.variations.length,4);assert.equal(lesson.conversations.length,2)
  assert.deepEqual(wire.variations,material.variations);assert.deepEqual(wire.conversations,material.conversations)
  assert.deepEqual(wire.conversation_practice,wire.conversations[0])
  results.push({id:row.id,variant:row.variant,status:'succeeded'})
 }catch(error){results.push({id:row.id,variant:row.variant,status:'failed',reason:error.message})}
}
writeFileSync(new URL('storage-check.json',directory),JSON.stringify({scope:'Isolated memory storage; no network or real cards',results},null,2))
console.log(JSON.stringify({checked:results.length,passed:results.filter(row=>row.status==='succeeded').length,failed:results.filter(row=>row.status==='failed')}))
if(results.some(row=>row.status==='failed'))process.exitCode=1
