import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluateVisit, hitOptions } from '../src/x-scoore/scoring.ts'

const hits = (...codes) => codes.map((code) => {
  const hit = hitOptions.find((option) => option.code === code)
  assert.ok(hit, `Ukjent treff: ${code}`)
  return hit
})

test('beregner og bekrefter en tur med tre korrigerte piler', () => {
  assert.deepEqual(evaluateVisit(501, hits('T20', 'S20')), { status: 'pending', remaining: 421, total: 80 })
  assert.deepEqual(evaluateVisit(501, hits('T20', 'T20', 'D20')), { status: 'ready', remaining: 341, total: 160 })
})

test('bruker dobbel ut og lar bust beholde poengene fra før turen', () => {
  assert.deepEqual(evaluateVisit(40, hits('D20')), { status: 'checkout', remaining: 0, total: 40 })
  assert.deepEqual(evaluateVisit(50, hits('D25')), { status: 'checkout', remaining: 0, total: 50 })
  assert.deepEqual(evaluateVisit(40, hits('S20', 'S20')), { status: 'bust', remaining: 40, total: 0 })
  assert.deepEqual(evaluateVisit(40, hits('T20')), { status: 'bust', remaining: 40, total: 0 })
  assert.deepEqual(evaluateVisit(40, hits('S19', 'S20')), { status: 'bust', remaining: 40, total: 0 })
})

test('krever at piler etter bust eller utgang fjernes før bekreftelse', () => {
  assert.equal(evaluateVisit(40, hits('D20', 'S1')).status, 'invalid')
  assert.equal(evaluateVisit(40, hits('T20', 'S1')).status, 'invalid')
  assert.equal(evaluateVisit(501, hits('S1', 'S1', 'S1', 'S1')).status, 'invalid')
  assert.equal(evaluateVisit(43, hits('S1', 'S1', 'S1', 'D20')).status, 'invalid')
})
