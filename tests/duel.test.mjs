import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chooseDuelTarget, DUEL_TARGETS, getDuelHistory } from '../src/duel.ts'

test('velger samme dobbel to ganger før neste og prioriterer svakeste etterpå', () => {
  assert.equal(chooseDuelTarget([]), 16)
  assert.equal(chooseDuelTarget([{ target: 16, visits: [1, 0, 1] }]), 16)
  assert.equal(chooseDuelTarget([{ target: 16, visits: [1, 0, 1] }, { target: 16, visits: [0, 0, 0] }]), 20)
  const history = DUEL_TARGETS.flatMap((target) => [
    { target, visits: target === 8 ? [0, 0, 0] : [1, 1, 1] },
    { target, visits: target === 8 ? [0, 0, 1] : [1, 1, 1] },
  ])
  assert.equal(chooseDuelTarget(history), 8)
})

test('historikken bruker bare gyldige dueller for spilleren og sorterer nyeste først', () => {
  const match = (playedAt, name, duelScore, gameMode = 'steinkjerduell') => ({ playedAt, gameMode, players: [{ name, duelScore }] })
  const history = getDuelHistory([
    match('2026-01-01', 'Ada', { target: 16, visits: [1, 1, 1] }),
    match('2026-03-01', 'ada', { target: 20, visits: [0, 2, 1] }),
    match('2026-04-01', 'Ada', { target: 16, visits: [4, 0, 0] }),
    match('2026-04-02', 'Ada', { target: 16 }),
    match('2026-05-01', 'Ada', { target: 16, visits: [1, 1, 1] }, '501'),
    match('2026-06-01', 'Anne', { target: 16, visits: [1, 1, 1] }),
  ], ' ADA ')
  assert.deepEqual(history.map((score) => score.target), [20, 16])
})
