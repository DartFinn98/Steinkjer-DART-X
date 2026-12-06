import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getSeasonRanking } from '../src/seasonRanking.ts'

const participant = (signupId, playerName) => ({
  signupId, playerName, seed: null, poolNumber: 1, advances: false,
})
const match = (id, playerOneSignupId, playerTwoSignupId, playerOneLegs, playerTwoLegs, winnerSignupId, playerStats = []) => ({
  id, phase: 'pool', roundNumber: 0, bracketPosition: 0, poolNumber: 1,
  playerOneSignupId, playerTwoSignupId, playerOneLegs, playerTwoLegs,
  winnerSignupId, bestOfLegs: 3, playerStats,
})
const tournament = (eventDate, participants, matches) => ({
  eventDate, participants, matches, cupRound: 0, createdAt: '', updatedAt: '',
})
const stats = (signupId, tons, oneEighties, highestCheckout) => ({
  signupId, tons, oneEighties, highestCheckout, fastestCheckoutDarts: null,
})

test('summerer poeng og statistikk på tvers av klubbkvelder for samme konto', () => {
  const tournaments = [
    tournament('2026-01-05', [participant('a-1', 'Ada'), participant('b-1', 'Bo')], [
      match('m1', 'a-1', 'b-1', 2, 0, 'a-1', [stats('a-1', 2, 1, 100), stats('b-1', 1, 0, 40)]),
    ]),
    tournament('2026-01-12', [participant('a-2', 'Ada D.'), participant('c-2', 'Cato')], [
      match('m2', 'a-2', 'c-2', 2, 1, 'a-2', [stats('a-2', 1, 2, 120)]),
    ]),
  ]
  const signups = [
    { id: 'a-1', eventDate: '2026-01-05', playerName: 'Ada', signedUpBy: 'account-a', signedUpAt: '' },
    { id: 'a-2', eventDate: '2026-01-12', playerName: 'Ada D.', signedUpBy: 'account-a', signedUpAt: '' },
    { id: 'b-1', eventDate: '2026-01-05', playerName: 'Bo', signedUpBy: 'account-b', signedUpAt: '' },
    { id: 'c-2', eventDate: '2026-01-12', playerName: 'Cato', signedUpBy: 'account-c', signedUpAt: '' },
  ]

  const ranking = getSeasonRanking(tournaments, signups)
  assert.deepEqual(ranking.map(({ playerName, points }) => [playerName, points]), [['Ada D.', 6], ['Cato', 0], ['Bo', 0]])
  assert.deepEqual(ranking[0], {
    playerId: 'account:account-a',
    playerName: 'Ada D.',
    points: 6,
    matchesPlayed: 2,
    wins: 2,
    draws: 0,
    losses: 0,
    legDifference: 3,
    tons: 3,
    oneEighties: 3,
    highestCheckout: 120,
    clubEvenings: 2,
  })
})

test('gir ett poeng hver for uavgjort og rangerer lik poengsum etter seire, leggdiff og 180', () => {
  const eventDate = '2026-02-02'
  const players = ['a', 'b', 'c'].map((id) => participant(id, id.toUpperCase()))
  const ranking = getSeasonRanking([
    tournament(eventDate, players, [
      match('draw', 'a', 'b', 1, 1, null),
      match('win', 'a', 'c', 2, 0, 'a', [stats('a', 0, 1, 0)]),
      match('other-win', 'b', 'c', 2, 0, 'b'),
    ]),
  ], [])

  assert.deepEqual(ranking.map(({ playerName, points, wins }) => [playerName, points, wins]), [
    ['A', 4, 1],
    ['B', 4, 1],
    ['C', 0, 0],
  ])
  assert.equal(ranking[0].oneEighties, 1)
  assert.equal(ranking[0].draws, 1)
  assert.equal(ranking[1].draws, 1)
})

test('utelater ikke fullførte kamper, walkover eller resultater uten gyldig vinner', () => {
  const players = ['a', 'b', 'c', 'd'].map((id) => participant(id, id.toUpperCase()))
  const ranking = getSeasonRanking([
    tournament('2026-03-02', players, [
      match('in-progress', 'a', 'b', null, null, null),
      match('walkover', 'a', null, null, null, 'a'),
      match('invalid-winner', 'a', 'c', 2, 0, 'c'),
    ]),
  ], [])

  assert.deepEqual(ranking, [])
})

test('slår sammen gjestepåmeldinger på normalisert navn og viser bare spillere med fullførte kamper', () => {
  const ranking = getSeasonRanking([
    tournament('2026-04-06', [participant('guest-1', '  Åse  Dart '), participant('guest-2', 'Jon')], [
      match('m1', 'guest-1', 'guest-2', 2, 1, 'guest-1'),
    ]),
    tournament('2026-04-13', [participant('guest-3', 'Åse Dart')], [
      match('walkover', 'guest-3', null, null, null, 'guest-3'),
    ]),
  ], [])

  assert.equal(ranking.length, 2)
  assert.equal(ranking[0].matchesPlayed, 1)
  assert.equal(ranking[0].clubEvenings, 1)
})
