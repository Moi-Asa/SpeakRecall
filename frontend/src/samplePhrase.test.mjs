import test from 'node:test'
import assert from 'node:assert/strict'
import {samplePhrase} from '../../shared/samplePhrase.ts'
import {hasValidLearningReferences,distinctVariations} from '../../shared/domain/variationValidation.ts'
import {matchesTarget} from '../../shared/domain/targetMatching.ts'
import {createInitialState,practiceReducer,MAX_ATTEMPTS} from '../../shared/domain/practiceModel.ts'
const material=samplePhrase.materials
test('every sample question is usable, distinct and uses the expression',()=>{
 assert.equal(hasValidLearningReferences(material),true)
 assert.equal(distinctVariations(material.variations,samplePhrase.japanese,samplePhrase.english,'pattern').length,5)
 const references=[material.sentence_practice,...material.variations,...material.conversations].map(item=>item.reference)
 assert.equal(new Set(references).size,8)
 for(const reference of references)assert.equal(matchesTarget(reference,material.target_forms),true,reference)
})
test('the sample runs through a whole review',()=>{
 let state=createInitialState('flashcard',{...samplePhrase,id:'sample',createdAt:'2026-11-25T00:00:00Z'},true)
 for(let i=0;i<MAX_ATTEMPTS;i++)state=practiceReducer(practiceReducer(state,{type:'reveal'}),{type:'rate',value:'not_yet',practicedAt:'2026-11-25T00:00:00Z'})
 assert.equal(state.phase,'complete');assert.equal(state.attempts.length,4)
})
