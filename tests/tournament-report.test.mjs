import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getTournamentSignupIds } from '../supabase/functions/send-match-report/tournament.ts'

const participants = [
  { signupId: 'a', playerName: 'Spiller A' },
  { signupId: 'b', playerName: 'Spiller B' },
]
const matches = [{
  id: 'match', playerOneSignupId: 'a', playerTwoSignupId: 'b',
  playerOneLegs: 2, playerTwoLegs: 1, winnerSignupId: 'a', bestOfLegs: 3,
}]
const report = {
  winnerName: 'Spiller A', bestOfLegs: 3,
  players: [{ name: 'Spiller A', legsWon: 2 }, { name: 'Spiller B', legsWon: 1 }],
}

test('turneringsrapport knyttes til de faktiske påmeldingene', () => {
  assert.deepEqual(getTournamentSignupIds(report, participants, matches, 'match'), ['a', 'b'])
})

test('en ulagret eller uoverensstemmende kamp gir ikke mottakere', () => {
  assert.throws(() => getTournamentSignupIds(report, participants, matches, 'ukjent'))
  assert.throws(() => getTournamentSignupIds({ ...report, winnerName: 'Spiller B' }, participants, matches, 'match'))
  assert.throws(() => getTournamentSignupIds({ ...report, players: [...report.players].reverse() }, participants, matches, 'match'))
  assert.throws(() => getTournamentSignupIds(report, participants, [{ ...matches[0], winnerSignupId: null }], 'match'))
})
