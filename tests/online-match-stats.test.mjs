import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isCheckoutPossible } from '../src/checkout.ts'
import { checkoutOpportunities, isNewOwnTurn } from '../src/onlineMatchStats.ts'

const visit = (legNumber, total, dartsThrown = 3, bust = false, checkout = false) => ({
  legNumber, total, dartsThrown, bust, checkout, darts: null,
})

test('finner mulige utganger med tilgjengelige piler', () => {
  assert.equal(isCheckoutPossible(170, 3), true)
  assert.equal(isCheckoutPossible(169, 3), false)
  assert.equal(isCheckoutPossible(50, 1), true)
  assert.equal(isCheckoutPossible(41, 1), false)
  assert.equal(isCheckoutPossible(41, 2), true)
  assert.equal(isCheckoutPossible(40, 0), false)
})

test('teller utgangsturer, bust og nytt legg uten å anslå dobbelpiler', () => {
  const visits = [
    visit(1, 180), visit(1, 180), visit(1, 100),
    visit(1, 20, 3, true), visit(1, 21), visit(1, 20, 1, false, true),
    visit(2, 180), visit(2, 152), visit(2, 100), visit(2, 69, 3, false, true),
  ]
  assert.deepEqual(checkoutOpportunities(visits), { checkouts: 2, opportunities: 5 })
  assert.deepEqual(checkoutOpportunities([visit(1, 180)]), { checkouts: 0, opportunities: 0 })
})

test('utgangsmuligheter bruker bare piler som gjenstår før 42', () => {
  const visits = [
    ...Array.from({ length: 4 }, () => visit(1, 100)),
    visit(1, 60),
    ...Array.from({ length: 8 }, () => visit(1, 0)),
    visit(1, 0, 2),
    visit(1, 0, 1),
  ]
  assert.deepEqual(checkoutOpportunities(visits), { checkouts: 0, opportunities: 10 })
})

test('turvarsel gjelder bare overgang til egen tur i samme kamp', () => {
  const waiting = { matchId: 'one', ownTurn: false }
  const own = { matchId: 'one', ownTurn: true }
  assert.equal(isNewOwnTurn(null, own), false)
  assert.equal(isNewOwnTurn(waiting, own), true)
  assert.equal(isNewOwnTurn(own, own), false)
  assert.equal(isNewOwnTurn(own, waiting), false)
  assert.equal(isNewOwnTurn(waiting, { matchId: 'two', ownTurn: true }), false)
})
