import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drawClubPools, getActiveTournamentRefereeSignupIds, getAvailableTournamentMatchCourt, getAvailableTournamentMatchesForCourt, getBusyTournamentSignupIds, getNextTournamentMatchForCourt, getPoolStandings, getTournamentMatchCourtNumber, getTournamentMatchRefereeSignupId, placeTournamentPlayer, setTournamentWalkover, undoTournamentWalkover, updateTournamentMatchResult } from '../src/tournament.ts'

const participant = (signupId, poolNumber, availability = 'ready') => ({
  signupId, playerName: signupId, poolNumber, availability, seed: null, advances: false,
})
const match = (id, poolNumber, playerOneSignupId, playerTwoSignupId, bracketPosition = 0) => ({
  id, phase: 'pool', roundNumber: 0, bracketPosition, poolNumber,
  playerOneSignupId, playerTwoSignupId, playerOneLegs: null, playerTwoLegs: null,
  winnerSignupId: null, bestOfLegs: 3,
})
const tournament = () => ({
  eventDate: '2026-01-01', cupRound: 0, createdAt: '', updatedAt: '',
  participants: [participant('a', 1), participant('b', 1), participant('c', 1), participant('d', 2), participant('e', 2), participant('f', 6), participant('g', 6)],
  matches: [match('other', 2, 'd', 'e'), match('shared', 6, 'f', 'g'), match('preferred', 1, 'a', 'b')],
})

test('baner fordeles på alle fem banene og deretter på nytt', () => {
  const t = tournament()
  assert.equal(getTournamentMatchCourtNumber(t, match('five', 5, 'a', 'b')), 5)
  assert.equal(getTournamentMatchCourtNumber(t, t.matches[1]), 1)
})

test('neste kamp velges på samme bane og helst i samme pulje, selv om andre kamper pågår', () => {
  const t = tournament()
  t.matches[0].inProgress = { courtNumber: 2 }
  assert.equal(getNextTournamentMatchForCourt(t, 1, 1)?.id, 'preferred')
  t.participants[0].availability = 'pause'
  assert.equal(getNextTournamentMatchForCourt(t, 1, 1)?.id, 'shared')
  t.participants[5].availability = 'not-arrived'
  assert.equal(getNextTournamentMatchForCourt(t, 1, 1), null)
})

test('neste kamp tilbys ikke på opptatt eller uavklart bane, eller når en spiller er opptatt', () => {
  const t = tournament()
  t.matches[0].inProgress = { courtNumber: 1 }
  assert.equal(getNextTournamentMatchForCourt(t, 1, 1), null)
  t.matches[0].inProgress = {}
  assert.equal(getNextTournamentMatchForCourt(t, 1, 1), null)
  t.matches[0] = { ...t.matches[0], playerOneSignupId: 'a', inProgress: { courtNumber: 2 } }
  assert.equal(getNextTournamentMatchForCourt(t, 1, 1)?.id, 'shared')
})

test('nettkamp opptar spillerne, men hindrer ikke valg av en fysisk bane', () => {
  const t = tournament()
  t.matches[0].inProgress = { onlineMatchId: 'online', refereeSignupId: null }
  assert.equal(getAvailableTournamentMatchCourt(t, t.matches[2]), 1)
  assert.deepEqual(getAvailableTournamentMatchesForCourt(t, 1).map((item) => item.id), ['shared', 'preferred'])
  assert.equal(getBusyTournamentSignupIds(t).has('d'), true)
  assert.equal(getBusyTournamentSignupIds(t).has('e'), true)
  t.matches[0].inProgress = {}
  assert.equal(getAvailableTournamentMatchCourt(t, t.matches[2]), null)
})

test('administrator kan velge en annen klar kamp på ledig bane, også fra en annen pulje', () => {
  const t = tournament()
  assert.deepEqual(getAvailableTournamentMatchesForCourt(t, 1).map((item) => item.id), ['other', 'shared', 'preferred'])
  t.matches[1].inProgress = { courtNumber: 2, refereeSignupId: 'a' }
  assert.deepEqual(getAvailableTournamentMatchesForCourt(t, 1).map((item) => item.id), ['other'])
  t.participants[3].availability = 'pause'
  assert.deepEqual(getAvailableTournamentMatchesForCourt(t, 1), [])
  t.matches[1].inProgress = { courtNumber: 1 }
  assert.deepEqual(getAvailableTournamentMatchesForCourt(t, 1), [])
  t.matches[1].inProgress = {}
  assert.deepEqual(getAvailableTournamentMatchesForCourt(t, 1), [])
})

test('manuelt kampvalg viser bare uferdige kamper i gjeldende fase', () => {
  const t = tournament()
  t.cupRound = 1
  t.matches.push({ ...match('cup', null, 'a', 'b'), phase: 'cup', roundNumber: 1 })
  t.matches.push({ ...match('finished', null, 'd', 'e'), phase: 'cup', roundNumber: 1, winnerSignupId: 'd' })
  t.matches.push({ ...match('later', null, 'f', 'g'), phase: 'cup', roundNumber: 2 })
  assert.deepEqual(getAvailableTournamentMatchesForCourt(t, 1).map((item) => item.id), ['cup'])
})

test('puljedommer foreslås også til siste kamp og må være tilgjengelig', () => {
  const t = tournament()
  const target = t.matches[2]
  assert.equal(getTournamentMatchRefereeSignupId(t, target), 'c')
  t.participants[2].availability = 'pause'
  assert.equal(getTournamentMatchRefereeSignupId(t, target), null)
  target.inProgress = { refereeSignupId: 'c' }
  assert.equal(getTournamentMatchRefereeSignupId(t, target), 'c')
})

test('en aktiv dommer kan ikke spille eller dømme en annen kamp, men blir ledig etterpå', () => {
  const t = tournament()
  t.matches[0].inProgress = { courtNumber: 2, refereeSignupId: 'c' }
  t.matches.push(match('referee-playing', 1, 'c', 'a', 1))
  assert.equal(getBusyTournamentSignupIds(t).has('c'), true)
  assert.equal(getNextTournamentMatchForCourt(t, 1, 1)?.id, 'preferred')
  assert.equal(getTournamentMatchRefereeSignupId(t, t.matches[2]), null)
  t.matches[2].inProgress = { courtNumber: 1, refereeSignupId: null }
  assert.equal(getNextTournamentMatchForCourt(t, 3, 1), null)
  delete t.matches[2].inProgress
  delete t.matches[0].inProgress
  t.matches[0].winnerSignupId = 'd'
  assert.equal(getBusyTournamentSignupIds(t).has('c'), false)
  assert.equal(getTournamentMatchRefereeSignupId(t, t.matches[2]), 'c')
})

test('cupdommer må være ledig, og en kamp uten dommer beholder ikke et gammelt forslag', () => {
  const t = tournament()
  const cup = { ...match('cup', null, 'a', 'b'), phase: 'cup', refereeSignupId: 'c' }
  t.matches.push(cup)
  assert.equal(getTournamentMatchRefereeSignupId(t, cup), 'c')
  t.matches[0].inProgress = { courtNumber: 2, refereeSignupId: 'c' }
  assert.equal(getTournamentMatchRefereeSignupId(t, cup), null)
  cup.inProgress = { courtNumber: 1, refereeSignupId: null }
  delete t.matches[0].inProgress
  assert.equal(getTournamentMatchRefereeSignupId(t, cup), null)
  assert.equal(getActiveTournamentRefereeSignupIds(t).has('c'), false)
  delete cup.inProgress.refereeSignupId
  assert.equal(getTournamentMatchRefereeSignupId(t, cup), 'c')
  assert.equal(getActiveTournamentRefereeSignupIds(t).has('c'), true)
})

test('puljens valgte standardbane brukes ikke automatisk når den er opptatt', () => {
  const t = tournament()
  t.poolCourts = { 1: 3 }
  const target = t.matches[2]
  assert.equal(getTournamentMatchCourtNumber(t, target), 3)
  assert.equal(getAvailableTournamentMatchCourt(t, target), 3)
  t.matches[0].inProgress = { courtNumber: 3 }
  assert.equal(getAvailableTournamentMatchCourt(t, target), null)
  t.matches[0].inProgress = {}
  assert.equal(getAvailableTournamentMatchCourt(t, target), null)
})

test('neste kamp fra samme pulje kan startes på ledig reservebane mens en annen puljekamp pågår', () => {
  const t = tournament()
  t.participants.push(participant('h', 1))
  const ongoing = match('ongoing', 1, 'a', 'b')
  ongoing.inProgress = { courtNumber: 1 }
  t.matches = [ongoing, match('busy-player', 1, 'a', 'c'), match('ready', 1, 'c', 'h')]
  assert.equal(getNextTournamentMatchForCourt(t, 2, 1)?.id, 'ready')
  assert.equal(getAvailableTournamentMatchCourt(t, t.matches[2]), null)
  ongoing.inProgress.courtNumber = 2
  assert.equal(getNextTournamentMatchForCourt(t, 2, 1), null)
})

test('tre spillere møter hverandre to ganger i samme pulje', () => {
  const signups = ['a', 'b', 'c'].map((id) => ({ id, playerName: id }))
  const drawn = drawClubPools('2026-01-01', signups, new Map())
  assert.equal(drawn.matches.length, 6)
  assert.equal(drawn.matches.filter((item) => item.poolMeeting === 1).length, 3)
  assert.equal(drawn.matches.filter((item) => item.poolMeeting === 2).length, 3)
})

test('spillere er klare ved trekking, men pause og ikke møtt hindrer kampstart', () => {
  const signups = ['a', 'b', 'c'].map((id) => ({ id, playerName: id }))
  const drawn = drawClubPools('2026-01-01', signups, new Map())
  assert.ok(drawn.participants.every((player) => player.availability === 'ready' && player.readySince === drawn.createdAt))
  assert.equal(getAvailableTournamentMatchesForCourt(drawn, 1).length, 6)
  assert.ok(getNextTournamentMatchForCourt(drawn, 1, 1))

  const player = drawn.participants[0]
  for (const status of ['pause', 'not-arrived']) {
    player.availability = status
    const available = getAvailableTournamentMatchesForCourt(drawn, 1)
    assert.equal(available.length, 2)
    assert.ok(available.every((game) => game.playerOneSignupId !== player.signupId && game.playerTwoSignupId !== player.signupId))
  }
})

test('spiller kan flyttes etter start uten å miste andre spilleres resultater', () => {
  const drawn = drawClubPools('2026-01-01', 'abcdefgh'.split('').map((id) => ({ id, playerName: id })), new Map())
  const sourcePlayers = drawn.participants.filter((player) => player.poolNumber === 1)
  const moved = sourcePlayers[0]
  const theirMatch = drawn.matches.find((game) => game.poolNumber === 1 && (game.playerOneSignupId === moved.signupId || game.playerTwoSignupId === moved.signupId))
  const otherMatch = drawn.matches.find((game) => game.poolNumber === 1 && game.playerOneSignupId !== moved.signupId && game.playerTwoSignupId !== moved.signupId)
  const played = updateTournamentMatchResult(updateTournamentMatchResult(drawn, theirMatch.id, 2, 0), otherMatch.id, 2, 1)
  const changed = placeTournamentPlayer(played, { id: moved.signupId, playerName: moved.playerName }, 2)
  assert.equal(changed.participants.find((player) => player.signupId === moved.signupId).poolNumber, 2)
  assert.equal(changed.matches.some((game) => game.id === theirMatch.id), false)
  assert.deepEqual(changed.matches.find((game) => game.id === otherMatch.id), played.matches.find((game) => game.id === otherMatch.id))
  assert.equal(changed.matches.filter((game) => game.poolNumber === 1).length, 6)
  assert.equal(changed.matches.filter((game) => game.poolNumber === 2 && (game.playerOneSignupId === moved.signupId || game.playerTwoSignupId === moved.signupId)).length, 4)
})

test('ny spiller gir nye kamper, mens tidligere returoppgjør beholdes', () => {
  const drawn = drawClubPools('2026-01-01', 'abc'.split('').map((id) => ({ id, playerName: id })), new Map())
  const returnGame = drawn.matches.find((game) => game.poolMeeting === 2)
  const played = updateTournamentMatchResult(drawn, returnGame.id, 2, 0)
  const changed = placeTournamentPlayer(played, { id: 'd', playerName: 'd' }, 1)
  assert.equal(changed.participants.find((player) => player.signupId === 'd').availability, 'ready')
  assert.equal(changed.matches.filter((game) => game.playerOneSignupId === 'd' || game.playerTwoSignupId === 'd').length, 3)
  assert.deepEqual(changed.matches.find((game) => game.id === returnGame.id), played.matches.find((game) => game.id === returnGame.id))
  assert.equal(changed.matches.length, 7)
})

test('flytting sperres ved pågående kamp, låst nettresultat eller startet cup', () => {
  const drawn = drawClubPools('2026-01-01', 'abcdefgh'.split('').map((id) => ({ id, playerName: id })), new Map())
  const player = drawn.participants.find((item) => item.poolNumber === 1)
  const game = drawn.matches.find((item) => item.playerOneSignupId === player.signupId || item.playerTwoSignupId === player.signupId)
  game.inProgress = { courtNumber: 1 }
  assert.throws(() => placeTournamentPlayer(drawn, { id: player.signupId, playerName: player.playerName }, 2), /pågående/)
  delete game.inProgress
  game.onlineResultId = 'online'
  assert.throws(() => placeTournamentPlayer(drawn, { id: player.signupId, playerName: player.playerName }, 2), /nettkamp/)
  delete game.onlineResultId
  drawn.cupRound = 1
  assert.throws(() => placeTournamentPlayer(drawn, { id: player.signupId, playerName: player.playerName }, 2), /cup/)
})

test('walkover registrerer og kan angre seier med riktig leggresultat', () => {
  const drawn = drawClubPools('2026-01-01', 'abc'.split('').map((id) => ({ id, playerName: id })), new Map())
  const game = drawn.matches[0]
  const result = setTournamentWalkover(drawn, game.id, game.playerTwoSignupId)
  const saved = result.matches.find((item) => item.id === game.id)
  assert.deepEqual([saved.playerOneLegs, saved.playerTwoLegs, saved.winnerSignupId, saved.walkover], [0, 2, game.playerTwoSignupId, true])
  assert.equal(getPoolStandings(result, 1).find((player) => player.signupId === game.playerTwoSignupId).wins, 1)
  assert.throws(() => setTournamentWalkover(result, game.id, game.playerOneSignupId), /Walkover/)
  const undone = undoTournamentWalkover(result, game.id).matches.find((item) => item.id === game.id)
  assert.equal(undone.winnerSignupId, null)
  assert.equal(undone.walkover, undefined)
  game.inProgress = { courtNumber: 1 }
  const activeResult = setTournamentWalkover(drawn, game.id, game.playerOneSignupId).matches.find((item) => item.id === game.id)
  assert.equal(activeResult.inProgress, undefined)
  assert.equal(activeResult.walkover, true)
  game.inProgress = { onlineMatchId: 'online' }
  assert.throws(() => setTournamentWalkover(drawn, game.id, game.playerOneSignupId), /nettkamp/)
})

test('flere enn tjue spillere fordeles jevnt på høyst fem puljer', () => {
  const signups = Array.from({ length: 26 }, (_, index) => ({ id: String(index), playerName: String(index) }))
  const seeds = new Map(signups.map((signup, index) => [signup.id, index + 1]))
  const drawn = drawClubPools('2026-01-01', signups, seeds)
  const sizes = [1, 2, 3, 4, 5].map((pool) => drawn.participants.filter((item) => item.poolNumber === pool).length)
  assert.deepEqual(sizes.sort((a, b) => a - b), [5, 5, 5, 5, 6])
  assert.equal(drawn.participants.length, 26)
  assert.equal(drawn.matches.length, 55)
})
