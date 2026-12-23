import { test } from 'node:test'
import assert from 'node:assert/strict'
import { leadingPlayerIndexes } from '../src/stein5kamp.ts'

test('finner vinneren blant tre eller fire spillere', () => {
  assert.deepEqual(leadingPlayerIndexes([10, 15, 20]), [2])
  assert.deepEqual(leadingPlayerIndexes([10, 25, 20, 30]), [3])
})

test('behandler bare delt høyeste poengsum som uavgjort', () => {
  assert.deepEqual(leadingPlayerIndexes([25, 10, 25]), [0, 2])
  assert.deepEqual(leadingPlayerIndexes([30, 20, 20, 10]), [0])
  assert.deepEqual(leadingPlayerIndexes([0, 0, 0, 0]), [0, 1, 2, 3])
})
