import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createInitialState, initialState, practiceReducer as reduce, routePractice, exerciseByStage, MAX_ATTEMPTS } from './practiceModel.ts'

for (const [rating, expected] of [['again','recall'],['hard','fluency'],['good','transfer']]) {
  test(`${rating} routes to ${expected} with self-assessment or correct evaluation`, () => {
    for (const evaluation of [null,'correct']) assert.equal(routePractice('recall',rating,evaluation,1), expected)
    assert.ok(exerciseByStage[expected].prompt)
    assert.ok(exerciseByStage[expected].reference)
  })
}
test('auxiliary evaluation never changes the self-rating category; malformed states repair safely', () => {
  for (const evaluation of ['incorrect','partial','uncertain','unknown']) {
    for (const rating of ['again','hard','good']) assert.equal(routePractice('transfer',rating,evaluation,2), rating==='again'?'recall':rating==='hard'?'fluency':'transfer')
  }
  assert.equal(routePractice('unexpected','good',null,1),'repair')
  assert.equal(routePractice('recall','unexpected',null,1),'repair')
  assert.ok(exerciseByStage.repair.hint)
})
test('every rating sequence ends within the attempt bound with available exercises', () => {
  function visit(state) {
    if (state.phase === 'complete') { assert.ok(state.attempts.length <= MAX_ATTEMPTS); return }
    assert.ok(state.exercise.prompt)
    for (const rating of ['again','hard','good']) {
      const next = reduce(reduce(reduce(state,{type:'reveal'}),{type:'rate',value:rating}),{type:'next'})
      assert.equal(next.attempts.length,state.attempts.length+1)
      visit(next)
    }
  }
  visit(initialState)
})
test('cannot skip; rating edits do not duplicate; next resets answer and evaluation', () => {
  assert.equal(reduce(initialState,{type:'next'}),initialState)
  assert.equal(reduce(initialState,{type:'rate',value:'good'}),initialState)
  let state=reduce(initialState,{type:'reveal'})
  assert.equal(reduce(state,{type:'next'}),state)
  state=reduce(state,{type:'rate',value:'again'})
  state=reduce(state,{type:'rate',value:'hard'})
  state=reduce(state,{type:'evaluate',value:'correct'})
  state=reduce(state,{type:'next'})
  assert.equal(state.attempts.length,1)
  assert.equal(state.attempts[0].rating,'hard')
  assert.equal(state.attempts[0].exerciseId,initialState.exercise.id)
  assert.equal(state.attempts[0].structure,initialState.exercise.structure)
  assert.equal(state.stage,'fluency')
  assert.equal(state.rating,null)
  assert.equal(state.evaluation,null)
  assert.equal(state.phase,'prompt')
  assert.deepEqual(reduce(state,{type:'restart'}),{...initialState,referenceSeen:true,recallContext:'after_reference'})
})
test('Good keeps the conversation category even with an auxiliary evaluation', () => {
  assert.equal(routePractice('transfer','good','correct',2),'transfer')
  assert.equal(routePractice('transfer','good',null,2),'transfer')
  let state=reduce(reduce(initialState,{type:'reveal'}),{type:'rate',value:'good'})
  state=reduce(state,{type:'evaluate',value:'uncertain'})
  state=reduce(state,{type:'next'})
  assert.equal(state.stage,'transfer')
  assert.equal(state.attempts[0].evaluation,'uncertain')
  assert.equal(routePractice('recall','again',null,MAX_ATTEMPTS),'complete')
})


test('current sessions default to flashcard with fresh histories', () => {
  const first = createInitialState()
  const second = createInitialState()
  assert.equal(first.mode, 'flashcard')
  assert.notEqual(first.attempts, second.attempts)
})

for (const mode of ['flashcard', 'voice']) {
  test(`${mode} shares routing and retains mode in every attempt, completion and restart`, () => {
    let state = createInitialState(mode)
    for (const rating of ['again', 'hard', 'good', 'good']) {
      state = reduce(state, {type:'reveal'})
      state = reduce(state, {type:'rate', value:rating})
      state = reduce(state, {type:'next'})
      assert.equal(state.mode, mode)
      assert.equal(state.attempts.at(-1).mode, mode)
    }
    assert.equal(state.phase, 'complete')
    assert.deepEqual(state.attempts.map(item=>item.rating), ['again','hard','good','good'])
    assert.ok(state.attempts.every(item => item.exerciseId && item.structure && item.mode === mode))
    assert.equal(reduce(state, {type:'next'}), state)
    const restarted = reduce(state, {type:'restart'})
    assert.equal(restarted.mode, mode)
    assert.equal(restarted.phase, 'prompt')
    assert.deepEqual(restarted.attempts, [])
    assert.equal(state.attempts.length, 4)
  })
}


test('second consecutive Good completes immediately when selected', () => {
  const answer = (state,rating) => reduce(reduce(reduce(state,{type:'reveal'}),{type:'rate',value:rating}),{type:'next'})
  let state=answer(initialState,'good')
  assert.equal(state.kind,'conversation')
  state=reduce(state,{type:'reveal'})
  state=reduce(state,{type:'rate',value:'good'})
  assert.equal(state.phase,'complete')
  assert.equal(state.completionReason,'good-streak')
  assert.deepEqual(state.attempts.map(item=>item.rating),['good','good'])
  assert.equal(reduce(state,{type:'next'}),state)
})
test('Again or Hard between Goods breaks the streak', () => {
  const answer = (state,rating) => reduce(reduce(reduce(state,{type:'reveal'}),{type:'rate',value:rating}),{type:'next'})
  for (const middle of ['again','hard']) {
    let state=answer(initialState,'good')
    state=answer(state,middle)
    state=reduce(reduce(state,{type:'reveal'}),{type:'rate',value:'good'})
    assert.notEqual(state.phase,'complete')
    state=reduce(state,{type:'next'})
    state=reduce(reduce(state,{type:'reveal'}),{type:'rate',value:'good'})
    assert.equal(state.completionReason,'good-streak')
  }
})
test('changing a radio selection on one question cannot count as two Goods', () => {
  let state=reduce(initialState,{type:'reveal'})
  state=reduce(state,{type:'rate',value:'good'})
  state=reduce(state,{type:'rate',value:'good'})
  assert.equal(state.phase,'revealed')
  assert.equal(state.attempts.length,0)
  assert.equal(reduce(state,{type:'restart'}).completionReason,null)
})
test('Again returns to the original without a structure hint; Hard selects saved variations', () => {
  const answer = (state,rating) => reduce(reduce(reduce(state,{type:'reveal'}),{type:'rate',value:rating}),{type:'next'})
  let state=answer(initialState,'hard')
  const question=state.exercise
  state=answer(state,'again')
  assert.equal(state.kind,'original')
  assert.equal(state.exercise.id,state.lesson.initial.id)
  assert.equal(state.exercise.reference,state.lesson.initial.reference)
  assert.equal(state.exercise.hint,undefined)
  state=answer(state,'hard')
  const second=state.exercise
  state=answer(state,'hard')
  assert.ok(state.lesson.variations.some(item=>item.id===second.id));assert.notEqual(second.id,state.exercise.id)
  assert.equal(state.attempts[1].exerciseId,question.id)
})

