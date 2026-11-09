import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {matchesTarget} from './targetMatching.ts'
import {hasValidLearningReferences} from './variationValidation.ts'
const read=name=>JSON.parse(readFileSync(new URL(`../../scripts/evals/${name}`,import.meta.url),'utf8'))
for(const c of read('asa62_target_cases.json'))test(`target: ${c.reference}`,()=>assert.equal(matchesTarget(c.reference,c.forms,true),c.expected))
for(const row of read('asa62_replay.json'))test(`ASA62 stored case ${row.id} is usable without dropping target verification`,()=>{
 const m=structuredClone(row.materials)
 // Server owns the compatibility metadata; same paired content must still match.
 const fields=['context','partner','prompt','reference']
 assert.ok(fields.every(k=>m.conversation_practice[k]===m.conversations[0][k]))
 m.conversation_practice=structuredClone(m.conversations[0])
 for(const [kind,items] of [['application',m.variations],['conversation',m.conversations]])for(const [i,q] of items.entries()){q.question_id??=`case-${row.id}-${kind}-${i}`;q.category=kind}
 m.conversation_practice=structuredClone(m.conversations[0])
 const material={...m,practice_type:m.practiceType??m.practice_type,target_structure:m.targetExpression??m.target_structure}
 assert.equal(hasValidLearningReferences(material),true)
 material.variations[0].reference='Bananas grow in warm climates.'
 assert.equal(hasValidLearningReferences(material),false)
})

for(const c of read('asa62_additional.json'))test(`ASA62 additional live case ${c.id}`,()=>{
 const m=structuredClone(c.materials)
 for(const [kind,items] of [['application',m.variations],['conversation',m.conversations]])for(const [i,q] of items.entries()){q.question_id??=`additional-${c.id}-${kind}-${i}`;q.category=kind}
 m.conversation_practice=structuredClone(m.conversations[0])
 assert.equal(hasValidLearningReferences({...m,practice_type:m.practiceType??m.practice_type,target_structure:m.targetExpression??m.target_structure}),c.expected)
})
