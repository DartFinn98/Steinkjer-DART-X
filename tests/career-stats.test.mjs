import { test } from 'node:test'
import assert from 'node:assert/strict'
import { summarizeCareer } from '../src/careerStats.ts'

const visit = (player, total, dartsThrown = 3, bust = false, checkout = false) => ({
  player, legNumber: 1, total, dartsThrown, bust, checkout,
})
const online = (id, status, winner, visits) => ({
  id, status, winner, player_one: 'me', player_two: 'opponent', visits,
})
const archived = (id, name, extra = {}) => ({
  id, playedAt: '', winnerName: name,
  players: [{ name, pointsScored: 120, dartsThrown: 6, tons: 1, oneEighties: 0, highestVisit: 100, ...extra }],
})

test('summerer fullførte nettkamper med arkivet og vekter snittet etter antall piler', () => {
  const games = [
    online('online-win', 'finished', 'me', [visit('me', 180), visit('me', 80, 2, true), visit('me', 40, 1, false, true), visit('opponent', 180)]),
    online('online-loss', 'finished', 'opponent', [visit('me', 60)]),
    online('waiting', 'awaiting_confirmation', 'me', [visit('me', 180)]),
    online('cancelled', 'cancelled', 'me', [visit('me', 180)]),
    { ...online('other', 'finished', 'me', [visit('me', 180)]), player_one: 'other' },
  ]
  assert.deepEqual(summarizeCareer([archived('archive', 'Spiller')], 'spiller', games, 'me'), {
    matches: 3, wins: 2, average3: 80, dartsThrown: 15, tons: 2, oneEighties: 1, highestVisit: 180,
  })
})

test('viser kontoens nettkamper uten profil og teller ikke samme kamp to ganger', () => {
  const game = online('same-id', 'finished', 'me', [visit('me', 100)])
  assert.deepEqual(summarizeCareer([], null, [game], 'me'), {
    matches: 1, wins: 1, average3: 100, dartsThrown: 3, tons: 1, oneEighties: 0, highestVisit: 100,
  })
  assert.equal(summarizeCareer([archived('same-id', 'Spiller')], 'spiller', [game], 'me').matches, 1)
  assert.equal(summarizeCareer([], null, [{ ...game, status: 'active' }], 'me').matches, 0)
})

test('beholder arkivets lagseiere', () => {
  const match = archived('team', 'Spiller', { teamId: 'A' })
  match.players.push({ name: 'Partner', teamId: 'A' })
  match.winnerName = 'Spiller + Partner'
  assert.equal(summarizeCareer([match], 'spiller', [], 'me').wins, 1)
})
