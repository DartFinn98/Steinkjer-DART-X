import { test } from 'node:test'
import assert from 'node:assert/strict'
import { needsCheckoutDeclaration, parseVisitTotal, previewVisit } from '../src/scoreEntry.ts'

test('summerer inntil tre tall og avviser ufullstendige eller ugyldige summer', () => {
  assert.equal(parseVisitTotal('10+20+54'), 84)
  assert.equal(parseVisitTotal(' 100 '), 100)
  assert.equal(parseVisitTotal('0+0+0'), 0)
  for (const value of ['', '10+', '+10', '10++20', '1+2+3+4', '181', '100+81', '-1', '2.5']) {
    assert.equal(parseVisitTotal(value), null, value)
  }
})

test('viser restpoeng, bust og mulig utgang uten å registrere turen', () => {
  assert.equal(previewVisit('10+20+54', 501, false), '84 poeng · 417 igjen')
  assert.equal(previewVisit('10+', 40, false), '10 poeng · 30 igjen')
  assert.equal(previewVisit('39', 40, false), '39 poeng · bust · 40 igjen')
  assert.equal(previewVisit('41', 40, false), '41 poeng · bust · 40 igjen')
  assert.equal(previewVisit('20', 40, true), '20 poeng · bust · 40 igjen')
  assert.equal(previewVisit('20+20', 40, false), '40 poeng · 0 igjen · utgang må bekreftes')
  assert.equal(previewVisit('1++', 40, false), null)
})

test('hurtigføring krever valg ved mulig utgang, men ikke ved vanlig tur', () => {
  assert.equal(needsCheckoutDeclaration('20+20', 40, false, false), true)
  assert.equal(needsCheckoutDeclaration('40', 40, true, false), false)
  assert.equal(needsCheckoutDeclaration('40', 40, false, true), false)
  assert.equal(needsCheckoutDeclaration('41', 40, false, false), false)
  assert.equal(needsCheckoutDeclaration('40', undefined, false, false), false)
})
