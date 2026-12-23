import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addCricketDart, applyCricketVisit, hasWonCricket } from '../src/cricket.ts'

test('legger piler i rekkefølge og avviser en fjerde pil', () => {
  const first = addCricketDart(['', '', ''], 'T20')
  assert.deepEqual(first, ['T20', '', ''])
  const second = addCricketDart(first, 'MISS')
  assert.deepEqual(second, ['T20', 'MISS', ''])
  const third = addCricketDart(second, 'BULL')
  assert.deepEqual(third, ['T20', 'MISS', 'BULL'])
  assert.equal(addCricketDart(third, 'S15'), null)
})

test('treff lukker felt og gir bare poeng mens en motstander har feltet åpent', () => {
  const first = applyCricketVisit({}, [{}], 0, [{ target: 20, marks: 3 }, { target: 20, marks: 2 }, { target: null, marks: 0 }])
  assert.equal(first.marks[20], 3)
  assert.equal(first.score, 40)
  const closed = applyCricketVisit(first.marks, [{ 20: 3 }], first.score, [{ target: 20, marks: 3 }, { target: 25, marks: 2 }])
  assert.equal(closed.score, 40)
  assert.equal(closed.marks[25], 2)
  assert.equal(hasWonCricket(closed.marks, closed.score, [0]), false)
})
