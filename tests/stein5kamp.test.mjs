import { test } from 'node:test'
import assert from 'node:assert/strict'
import { leadingPlayerIndexes, nextFiveKampTurn } from '../src/stein5kamp.ts'

test('finner vinneren blant tre eller fire spillere', () => {
  assert.deepEqual(leadingPlayerIndexes([10, 15, 20]), [2])
  assert.deepEqual(leadingPlayerIndexes([10, 25, 20, 30]), [3])
})

test('behandler bare delt høyeste poengsum som uavgjort', () => {
  assert.deepEqual(leadingPlayerIndexes([25, 10, 25]), [0, 2])
  assert.deepEqual(leadingPlayerIndexes([30, 20, 20, 10]), [0])
  assert.deepEqual(leadingPlayerIndexes([0, 0, 0, 0]), [0, 1, 2, 3])
})

test('går til neste spiller og deretter første spiller i neste runde', () => {
  const available = [[true, true], [true, true], [true, true]]
  assert.deepEqual(nextFiveKampTurn(available, 0, 0), { player: 1, round: 0 })
  assert.deepEqual(nextFiveKampTurn(available, 2, 0), { player: 0, round: 1 })
  assert.equal(nextFiveKampTurn(available, 2, 1), null)
})

test('hopper over runder som er låst etter utgang', () => {
  const available = [[true, false, false, true], [true, true, true, true], [true, false, false, true]]
  assert.deepEqual(nextFiveKampTurn(available, 2, 0), { player: 1, round: 1 })
  assert.deepEqual(nextFiveKampTurn(available, 1, 1), { player: 1, round: 2 })
  assert.deepEqual(nextFiveKampTurn(available, 1, 2), { player: 0, round: 3 })
})
