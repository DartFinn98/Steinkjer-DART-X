import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contrastRatio, resolvePlayerColors, uniquePlayerColors } from '../src/scoreboardColors.ts'

test('kontrastvarsling skiller lesbare og uleselige fargekombinasjoner', () => {
  assert.equal(contrastRatio({ background: '#000000', text: '#ffffff' }), 21)
  assert.ok(contrastRatio({ background: '#ffff00', text: '#ffffff' }) < 4.5)
})

test('turneringspåmelding velger kontoens farger selv om påmeldingsnavnet er annerledes', () => {
  const profile = { background: '#123456', text: '#ffffff' }
  const signup = { background: '#654321', text: '#ffffff' }
  assert.deepEqual(resolvePlayerColors('Ada', 'signup-1', { ada: profile }, { 'signup-1': signup }), signup)
  assert.equal(resolvePlayerColors('Ada', 'signup-1', { ada: profile }, { 'signup-1': null }), undefined)
  assert.deepEqual(resolvePlayerColors(' Ada ', null, { ada: profile }, {}), profile)
  assert.equal(resolvePlayerColors('Ukjent', null, { ada: profile }, {}), undefined)
  assert.equal(resolvePlayerColors('constructor', null, {}, {}), undefined)
})

test('spillerfarger brukes bare når spillerprofilen har én eier', () => {
  const first = { background: '#123456', text: '#ffffff' }
  const second = { background: '#654321', text: '#000000' }
  assert.deepEqual(uniquePlayerColors([
    { playerId: 'ada', colors: first },
    { playerId: 'anne', colors: second },
    { playerId: 'ada', colors: second },
  ]), { anne: second })
})
