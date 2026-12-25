import type { ClubTournament, TournamentMatch, TournamentParticipant } from './database'

function shuffle<T>(items: T[]): T[] {
  const shuffled = [...items]
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1))
    ;[shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]]
  }
  return shuffled
}

function createPoolMatches(participants: TournamentParticipant[]): TournamentMatch[] {
  const matches: TournamentMatch[] = []
  const poolNumbers = Array.from(new Set(participants.map((participant) => participant.poolNumber).filter((pool): pool is number => pool !== null)))
  for (const poolNumber of poolNumbers) {
    const players = participants.filter((participant) => participant.poolNumber === poolNumber)
    let bracketPosition = 0
    const matchups: Array<[TournamentParticipant, TournamentParticipant]> = []
    for (let first = 0; first < players.length; first += 1) {
      for (let second = first + 1; second < players.length; second += 1) {
        matchups.push([players[first], players[second]])
      }
    }
    const meetings = players.length === 3
      ? [
        ...matchups.map(([playerOne, playerTwo]) => ({ playerOne, playerTwo, poolMeeting: 1 as const })),
        ...matchups.map(([playerOne, playerTwo]) => ({ playerOne: playerTwo, playerTwo: playerOne, poolMeeting: 2 as const })),
      ]
      : matchups.map(([playerOne, playerTwo]) => ({ playerOne, playerTwo, poolMeeting: 1 as const }))
    for (const { playerOne, playerTwo, poolMeeting } of meetings) {
      matches.push({
        id: `pool:${poolNumber}:${playerOne.signupId}:${playerTwo.signupId}:${poolMeeting}`,
        phase: 'pool',
        roundNumber: 0,
        bracketPosition,
        poolNumber,
        playerOneSignupId: playerOne.signupId,
        playerTwoSignupId: playerTwo.signupId,
        playerOneLegs: null,
        playerTwoLegs: null,
        winnerSignupId: null,
        poolMeeting,
        bestOfLegs: 3,
      })
      bracketPosition += 1
    }
  }
  return matches
}

export function drawClubPools(
  eventDate: string,
  signups: Array<{ id: string; playerName: string }>,
  seedRanks: Map<string, number>,
): ClubTournament {
  if (signups.length < 2) throw new Error('Det må være minst to påmeldte for å trekke puljer.')
  const uniqueSeeds = Array.from(seedRanks.values())
  if (new Set(uniqueSeeds).size !== uniqueSeeds.length) throw new Error('Hvert seedingsnummer må være unikt.')

  const poolCount = Math.min(5, Math.ceil(signups.length / 4))
  const poolSizes = Array.from({ length: poolCount }, (_, index) =>
    Math.floor(signups.length / poolCount) + (index < signups.length % poolCount ? 1 : 0))
  const now = new Date().toISOString()
  const participants: TournamentParticipant[] = signups.map((signup) => ({
    signupId: signup.id,
    playerName: signup.playerName,
    seed: seedRanks.get(signup.id) ?? null,
    poolNumber: null,
    advances: false,
    availability: 'ready',
    readySince: now,
  }))
  const pools = poolSizes.map((): TournamentParticipant[] => [])
  const seeded = participants.filter((participant) => participant.seed !== null)
    .sort((first, second) => first.seed! - second.seed!)
  const unseeded = shuffle(participants.filter((participant) => participant.seed === null))
  const seedOrder = Array.from({ length: seeded.length }, (_, index) => {
    const round = Math.floor(index / poolCount)
    const position = index % poolCount
    return round % 2 === 0 ? position : poolCount - position - 1
  })
  seeded.forEach((participant, index) => {
    const poolIndex = seedOrder[index]
    pools[poolIndex].push({ ...participant, poolNumber: poolIndex + 1 })
  })

  for (const participant of unseeded) {
    const leastFilledSize = Math.min(...pools.map((pool) => pool.length))
    const eligiblePools = pools.flatMap((pool, index) => pool.length === leastFilledSize ? [index] : [])
    const poolIndex = eligiblePools[Math.floor(Math.random() * eligiblePools.length)]
    pools[poolIndex].push({ ...participant, poolNumber: poolIndex + 1 })
  }

  const drawnParticipants = pools.flat()
  return {
    eventDate,
    participants: drawnParticipants,
    matches: createPoolMatches(drawnParticipants),
    cupRound: 0,
    createdAt: now,
    updatedAt: now,
  }
}

export function placeTournamentPlayer(
  tournament: ClubTournament,
  signup: { id: string; playerName: string },
  poolNumber: number,
): ClubTournament {
  if (tournament.cupRound !== 0 || tournament.matches.some((match) => match.phase === 'cup')) {
    throw new Error('Puljene kan ikke endres etter at cupen er opprettet.')
  }
  if (!tournament.participants.some((participant) => participant.poolNumber === poolNumber)) {
    throw new Error('Velg en eksisterende pulje.')
  }
  const existing = tournament.participants.find((participant) => participant.signupId === signup.id)
  if (existing?.poolNumber === poolNumber) throw new Error('Spilleren er allerede i denne puljen.')
  if (existing && getBusyTournamentSignupIds(tournament).has(existing.signupId)) {
    throw new Error('Spilleren spiller eller dømmer en pågående kamp.')
  }
  const previousMatches = existing
    ? tournament.matches.filter((match) => match.phase === 'pool'
      && (match.playerOneSignupId === existing.signupId || match.playerTwoSignupId === existing.signupId))
    : []
  if (previousMatches.some((match) => match.onlineResultId)) {
    throw new Error('Spilleren kan ikke flyttes fordi en tidligere nettkamp er låst.')
  }
  const now = new Date().toISOString()
  const participant: TournamentParticipant = existing
    ? { ...existing, poolNumber, advances: false }
    : { signupId: signup.id, playerName: signup.playerName, seed: null, poolNumber, advances: false, availability: 'ready', readySince: now }
  const participants = [...tournament.participants.filter((item) => item.signupId !== signup.id), participant]
  const affectedPools = new Set([poolNumber, existing?.poolNumber].filter((pool): pool is number => pool != null))
  const unaffected = tournament.matches.filter((match) => match.phase !== 'pool' || !affectedPools.has(match.poolNumber!))
  const previous = tournament.matches.filter((match) => match.phase === 'pool' && affectedPools.has(match.poolNumber!)
    && !previousMatches.includes(match))
  const desired = createPoolMatches(participants.filter((item) => item.poolNumber !== null && affectedPools.has(item.poolNumber)))
  const sameMeeting = (first: TournamentMatch, second: TournamentMatch) =>
    first.poolNumber === second.poolNumber
    && (first.poolMeeting ?? 1) === (second.poolMeeting ?? 1)
    && ((first.playerOneSignupId === second.playerOneSignupId && first.playerTwoSignupId === second.playerTwoSignupId)
      || (first.playerOneSignupId === second.playerTwoSignupId && first.playerTwoSignupId === second.playerOneSignupId))
  const kept = new Set<TournamentMatch>()
  const scheduled = desired.map((match) => {
    const old = previous.find((item) => !kept.has(item) && sameMeeting(item, match))
    if (old) kept.add(old)
    return old ?? match
  })
  const extraPlayed = previous.filter((match) => !kept.has(match) && (match.winnerSignupId || match.inProgress))
  return { ...tournament, participants, matches: [...unaffected, ...scheduled, ...extraPlayed], updatedAt: now }
}

export function updateTournamentMatchResult(
  tournament: ClubTournament,
  matchId: string,
  playerOneLegs: number,
  playerTwoLegs: number,
): ClubTournament {
  const match = tournament.matches.find((candidate) => candidate.id === matchId)
  if (!match || !match.playerTwoSignupId) throw new Error('Kampen finnes ikke eller kan ikke spilles.')
  const legsToWin = Math.floor(match.bestOfLegs / 2) + 1
  const validScore = (score: number) => Number.isInteger(score) && score >= 0 && score <= legsToWin
  if (!validScore(playerOneLegs)
    || !validScore(playerTwoLegs)
    || (playerOneLegs !== legsToWin && playerTwoLegs !== legsToWin)
    || playerOneLegs === playerTwoLegs) {
    throw new Error(`Før et gyldig resultat i best av ${match.bestOfLegs} legg (først til ${legsToWin}).`)
  }

  const winnerSignupId = playerOneLegs > playerTwoLegs ? match.playerOneSignupId : match.playerTwoSignupId
  const matches = tournament.matches.map((candidate) => {
    if (candidate.id !== matchId) return candidate
    const completedMatch = { ...candidate }
    delete completedMatch.inProgress
    delete completedMatch.walkover
    return { ...completedMatch, playerOneLegs, playerTwoLegs, winnerSignupId }
  })
  return { ...tournament, matches, updatedAt: new Date().toISOString() }
}

export function setTournamentWalkover(tournament: ClubTournament, matchId: string, winnerId: string): ClubTournament {
  const match = tournament.matches.find((item) => item.id === matchId)
  if (!match || !match.playerTwoSignupId || match.winnerSignupId || match.inProgress?.onlineMatchId
    || ![match.playerOneSignupId, match.playerTwoSignupId].includes(winnerId)) {
    throw new Error('Walkover kan ikke registreres på en avgjort kamp eller en pågående nettkamp.')
  }
  if ((match.phase === 'pool' && tournament.cupRound > 0)
    || (match.phase === 'cup' && match.roundNumber !== tournament.cupRound)) {
    throw new Error('Walkover kan bare registreres i gjeldende fase.')
  }
  const legsToWin = Math.floor(match.bestOfLegs / 2) + 1
  const updated = updateTournamentMatchResult(tournament, matchId,
    winnerId === match.playerOneSignupId ? legsToWin : 0,
    winnerId === match.playerTwoSignupId ? legsToWin : 0)
  return { ...updated, matches: updated.matches.map((item) => item.id === matchId ? { ...item, walkover: true } : item) }
}

export function undoTournamentWalkover(tournament: ClubTournament, matchId: string): ClubTournament {
  const match = tournament.matches.find((item) => item.id === matchId)
  if (!match?.walkover || !match.winnerSignupId) throw new Error('Kampen har ikke en walkover som kan angres.')
  if ((match.phase === 'pool' && tournament.cupRound > 0)
    || (match.phase === 'cup' && tournament.matches.some((item) => item.phase === 'cup' && item.roundNumber > match.roundNumber))) {
    throw new Error('Resultatet kan ikke angres etter at neste cupfase er startet.')
  }
  return { ...tournament, matches: tournament.matches.map((item) => {
    if (item.id !== matchId) return item
    const reset = { ...item, playerOneLegs: null, playerTwoLegs: null, winnerSignupId: null }
    delete reset.walkover
    return reset
  }), updatedAt: new Date().toISOString() }
}

export function getPoolStandings(tournament: ClubTournament, poolNumber: number) {
  const wins = new Map<string, number>()
  const legDifference = new Map<string, number>()
  for (const participant of tournament.participants.filter((item) => item.poolNumber === poolNumber)) {
    wins.set(participant.signupId, 0)
    legDifference.set(participant.signupId, 0)
  }
  for (const match of tournament.matches.filter((item) => item.phase === 'pool' && item.poolNumber === poolNumber && item.winnerSignupId)) {
    if (match.playerOneLegs === null || match.playerTwoLegs === null || !match.winnerSignupId) continue
    wins.set(match.winnerSignupId, (wins.get(match.winnerSignupId) ?? 0) + 1)
    legDifference.set(match.playerOneSignupId, (legDifference.get(match.playerOneSignupId) ?? 0) + match.playerOneLegs - match.playerTwoLegs)
    legDifference.set(match.playerTwoSignupId!, (legDifference.get(match.playerTwoSignupId!) ?? 0) + match.playerTwoLegs - match.playerOneLegs)
  }
  return tournament.participants
    .filter((participant) => participant.poolNumber === poolNumber)
    .map((participant) => ({
      ...participant,
      wins: wins.get(participant.signupId) ?? 0,
      legDifference: legDifference.get(participant.signupId) ?? 0,
    }))
    .sort((first, second) => second.wins - first.wins || second.legDifference - first.legDifference || (first.seed ?? Infinity) - (second.seed ?? Infinity) || first.playerName.localeCompare(second.playerName, 'nb'))
}

export function setTournamentAdvancement(tournament: ClubTournament, advancesIds: Set<string>): ClubTournament {
  const poolMatches = tournament.matches.filter((match) => match.phase === 'pool')
  if (poolMatches.some((match) => !match.winnerSignupId)) throw new Error('Registrer alle puljekampene før du velger hvem som går videre.')
  if (advancesIds.size < 2) throw new Error('Velg minst to spillere til cupen.')
  const participants = tournament.participants.map((participant) => ({
    ...participant,
    advances: advancesIds.has(participant.signupId),
  }))
  const standingsByPool = new Map<number, ReturnType<typeof getPoolStandings>>()
  for (const poolNumber of new Set(participants.flatMap((participant) => participant.poolNumber === null ? [] : [participant.poolNumber]))) {
    standingsByPool.set(poolNumber, getPoolStandings(tournament, poolNumber))
  }
  const poolPositions = new Map<string, number>()
  for (const standings of standingsByPool.values()) {
    standings.forEach((participant, index) => poolPositions.set(participant.signupId, index + 1))
  }
  const standingsBySignupId = new Map(
    Array.from(standingsByPool.values()).flatMap((standings) => standings.map((standing) => [standing.signupId, standing] as const)),
  )
  const entries = participants.filter((participant) => participant.advances).sort((first, second) =>
    (poolPositions.get(first.signupId) ?? Infinity) - (poolPositions.get(second.signupId) ?? Infinity)
    || (standingsBySignupId.get(second.signupId)?.wins ?? 0) - (standingsBySignupId.get(first.signupId)?.wins ?? 0)
    || (standingsBySignupId.get(second.signupId)?.legDifference ?? 0) - (standingsBySignupId.get(first.signupId)?.legDifference ?? 0)
    || (first.seed ?? Infinity) - (second.seed ?? Infinity)
    || first.playerName.localeCompare(second.playerName, 'nb'))
  const bracketSize = 2 ** Math.ceil(Math.log2(entries.length))
  const seedOrder = bracketSeedOrder(bracketSize)
  const byeCount = bracketSize - entries.length
  const byeParticipants = entries.slice(0, byeCount)
  const remainingPools = new Map<number | null, TournamentParticipant[]>()
  for (const participant of entries.slice(byeCount)) {
    const pool = remainingPools.get(participant.poolNumber) ?? []
    pool.push(participant)
    remainingPools.set(participant.poolNumber, pool)
  }
  const entryRanks = new Map(entries.map((participant, index) => [participant.signupId, index]))
  const pairings: Array<[TournamentParticipant, TournamentParticipant]> = []
  while (Array.from(remainingPools.values()).some((pool) => pool.length > 0)) {
    const availablePools = Array.from(remainingPools.entries())
      .filter(([, pool]) => pool.length > 0)
      .sort((first, second) => second[1].length - first[1].length
        || (entryRanks.get(first[1][0].signupId) ?? Infinity) - (entryRanks.get(second[1][0].signupId) ?? Infinity))
    if (availablePools.length > 1) {
      const firstPool = availablePools[0][1]
      const secondPool = availablePools[1][1]
      const firstPlayer = firstPool.shift()
      const secondPlayer = secondPool.pop()
      if (!firstPlayer || !secondPlayer) throw new Error('Cup-trekningen kunne ikke opprettes.')
      pairings.push((entryRanks.get(firstPlayer.signupId) ?? Infinity) < (entryRanks.get(secondPlayer.signupId) ?? Infinity)
        ? [firstPlayer, secondPlayer]
        : [secondPlayer, firstPlayer])
    } else {
      const finalPool = availablePools[0]?.[1] ?? []
      while (finalPool.length > 0) {
        const firstPlayer = finalPool.shift()
        const secondPlayer = finalPool.pop()
        if (!firstPlayer || !secondPlayer) throw new Error('Cup-trekningen kunne ikke opprettes.')
        pairings.push((entryRanks.get(firstPlayer.signupId) ?? Infinity) < (entryRanks.get(secondPlayer.signupId) ?? Infinity)
          ? [firstPlayer, secondPlayer]
          : [secondPlayer, firstPlayer])
      }
    }
  }

  const matchSlots = seedOrder.map((firstSeed, index) => index % 2 === 0
    ? { firstSeed, secondSeed: seedOrder[index + 1] }
    : null)
    .filter((slot): slot is { firstSeed: number; secondSeed: number } => slot !== null)
  const byeSlots = matchSlots
    .filter((slot) => (slot.firstSeed <= entries.length) !== (slot.secondSeed <= entries.length))
    .sort((first, second) => Math.min(first.firstSeed, first.secondSeed) - Math.min(second.firstSeed, second.secondSeed))
  const pairedSlots = matchSlots
    .filter((slot) => slot.firstSeed <= entries.length && slot.secondSeed <= entries.length)
    .sort((first, second) => Math.min(first.firstSeed, first.secondSeed) - Math.min(second.firstSeed, second.secondSeed))
  const entriesBySeed = new Map<number, TournamentParticipant>()
  byeSlots.forEach((slot, index) => {
    entriesBySeed.set(Math.min(slot.firstSeed, slot.secondSeed), byeParticipants[index])
  })
  const pairingsByPosition = new Map<number, [TournamentParticipant, TournamentParticipant]>()
  pairings.forEach((pairing, index) => {
    const slot = pairedSlots[index]
    if (!slot) throw new Error('Cup-trekningen kunne ikke opprettes.')
    const firstSeed = Math.min(slot.firstSeed, slot.secondSeed)
    pairingsByPosition.set(Math.floor((seedOrder.indexOf(firstSeed)) / 2), pairing)
  })
  const firstRoundBestOfLegs = entries.length === 2 ? 9 : bracketSize === 4 ? 7 : 5
  const poolMatchesForCup = Array.from({ length: bracketSize / 2 }, (_, index) => {
    const firstSeed = seedOrder[index * 2]
    const secondSeed = seedOrder[index * 2 + 1]
    const topSeed = Math.min(firstSeed, secondSeed)
    const byePlayer = entriesBySeed.get(topSeed)
    const pairing = pairingsByPosition.get(index)
    const playerOne = byePlayer ?? pairing?.[0]
    const playerTwo = byePlayer ? undefined : pairing?.[1]
    if (!playerOne && !playerTwo) throw new Error('Cup-trekningen kunne ikke opprettes.')
    const winnerSignupId = !playerTwo && playerOne ? playerOne.signupId : null
    return {
      id: `cup:1:${index}`,
      phase: 'cup' as const,
      roundNumber: 1,
      bracketPosition: index,
      poolNumber: null,
      playerOneSignupId: playerOne!.signupId,
      playerTwoSignupId: playerTwo?.signupId ?? null,
      playerOneLegs: null,
      playerTwoLegs: null,
      winnerSignupId,
      bestOfLegs: firstRoundBestOfLegs as 5 | 7 | 9,
    }
  })
  return {
    ...tournament,
    participants,
    matches: [...poolMatches, ...poolMatchesForCup],
    cupRound: 1,
    updatedAt: new Date().toISOString(),
  }
}

function bracketSeedOrder(size: number): number[] {
  let order = [1, 2]
  while (order.length < size) {
    const nextSize = order.length * 2 + 1
    order = order.flatMap((seed) => [seed, nextSize - seed])
  }
  return order
}

export function createNextCupRound(tournament: ClubTournament): ClubTournament {
  const currentRoundMatches = tournament.matches
    .filter((match) => match.phase === 'cup' && match.roundNumber === tournament.cupRound)
    .sort((first, second) => first.bracketPosition - second.bracketPosition)
  if (currentRoundMatches.length === 0 || currentRoundMatches.some((match) => !match.winnerSignupId)) {
    throw new Error('Registrer alle kampene i cuprunden før neste runde trekkes.')
  }
  if (currentRoundMatches.length === 1) throw new Error('Turneringen er ferdig.')

  const winners = currentRoundMatches.map((match) => tournament.participants.find((participant) => participant.signupId === match.winnerSignupId))
    .filter((participant): participant is TournamentParticipant => Boolean(participant))
  const roundNumber = tournament.cupRound + 1
  const finalRound = winners.length === 2
  const semifinalRound = winners.length === 4
  const bestOfLegs = finalRound ? 9 : semifinalRound ? 7 : 5
  const matches: TournamentMatch[] = []
  for (let index = 0; index < winners.length; index += 2) {
    const playerOne = winners[index]
    const playerTwo = winners[index + 1]
    if (!playerOne || !playerTwo) throw new Error('Cup-runden har et ugyldig antall spillere.')
    const parentPositions = new Set([index, index + 1])
    const refereeSignupId = currentRoundMatches
      .filter((match) => parentPositions.has(match.bracketPosition))
      .map((match) => match.winnerSignupId === match.playerOneSignupId
        ? match.playerTwoSignupId
        : match.winnerSignupId === match.playerTwoSignupId
          ? match.playerOneSignupId
          : null)
      .find((signupId): signupId is string => Boolean(signupId))
    matches.push({
      id: `cup:${roundNumber}:${index / 2}`,
      phase: 'cup',
      roundNumber,
      bracketPosition: index / 2,
      poolNumber: null,
      playerOneSignupId: playerOne.signupId,
      playerTwoSignupId: playerTwo.signupId,
      playerOneLegs: null,
      playerTwoLegs: null,
      winnerSignupId: null,
      ...(refereeSignupId ? { refereeSignupId } : {}),
      bestOfLegs: bestOfLegs as 5 | 7 | 9,
    })
  }
  return {
    ...tournament,
    matches: [...tournament.matches, ...matches],
    cupRound: roundNumber,
    updatedAt: new Date().toISOString(),
  }
}

export function getNextQueuedTournamentMatch(tournament: ClubTournament): TournamentMatch | null {
  const matches = tournament.cupRound > 0
    ? tournament.matches.filter((match) => match.phase === 'cup' && match.roundNumber === tournament.cupRound)
    : tournament.matches.filter((match) => match.phase === 'pool')
  return matches
    .filter((match) => match.winnerSignupId === null && !match.inProgress && match.playerTwoSignupId !== null)
    .sort((first, second) => first.poolNumber !== second.poolNumber
      ? (first.poolNumber ?? 0) - (second.poolNumber ?? 0)
      : first.bracketPosition - second.bracketPosition)[0] ?? null
}

export function getTournamentMatchCourtNumber(tournament: ClubTournament, match: TournamentMatch): 1 | 2 | 3 | 4 | 5 {
  const playerOnePool = tournament.participants.find((participant) => participant.signupId === match.playerOneSignupId)?.poolNumber
  const playerTwoPool = tournament.participants.find((participant) => participant.signupId === match.playerTwoSignupId)?.poolNumber
  const poolNumber = match.phase === 'pool' ? match.poolNumber : playerOnePool ?? playerTwoPool
  const courts = [1, 2, 3, 4, 5] as const
  return poolNumber && poolNumber > 0 ? tournament.poolCourts?.[String(poolNumber)] ?? courts[(poolNumber - 1) % courts.length] : 1
}

export function getAvailableTournamentMatchCourt(tournament: ClubTournament, match: TournamentMatch): 1 | 2 | 3 | 4 | 5 | null {
  const activeMatches = tournament.matches.filter((candidate) => candidate.inProgress && !candidate.inProgress.onlineMatchId)
  if (activeMatches.some((candidate) => !candidate.inProgress?.courtNumber)) return null
  const occupied = new Set(activeMatches.map((candidate) => candidate.inProgress?.courtNumber))
  const preferred = getTournamentMatchCourtNumber(tournament, match)
  return occupied.has(preferred) ? null : preferred
}

export function getActiveTournamentRefereeSignupIds(tournament: ClubTournament): Set<string> {
  return new Set(tournament.matches.flatMap((match) => {
    if (!match.inProgress) return []
    const referee = match.inProgress.refereeSignupId === undefined
      ? match.refereeSignupId
      : match.inProgress.refereeSignupId
    return referee ? [referee] : []
  }))
}

export function getBusyTournamentSignupIds(tournament: ClubTournament): Set<string> {
  const busy = getActiveTournamentRefereeSignupIds(tournament)
  for (const match of tournament.matches) {
    if (!match.inProgress) continue
    busy.add(match.playerOneSignupId)
    if (match.playerTwoSignupId) busy.add(match.playerTwoSignupId)
  }
  return busy
}

export function getAvailableTournamentMatchesForCourt(tournament: ClubTournament, court: 1 | 2 | 3 | 4 | 5): TournamentMatch[] {
  const activeMatches = tournament.matches.filter((match) => match.inProgress && !match.inProgress.onlineMatchId)
  if (activeMatches.some((match) => !match.inProgress?.courtNumber || match.inProgress.courtNumber === court)) return []
  const busy = getBusyTournamentSignupIds(tournament)
  const available = new Set(tournament.participants
    .filter((participant) => (participant.availability ?? 'ready') === 'ready')
    .map((participant) => participant.signupId))
  return tournament.matches
    .filter((match) => match.winnerSignupId === null && !match.inProgress && match.playerTwoSignupId !== null
      && (tournament.cupRound > 0 ? match.phase === 'cup' && match.roundNumber === tournament.cupRound : match.phase === 'pool')
      && !busy.has(match.playerOneSignupId) && !busy.has(match.playerTwoSignupId)
      && available.has(match.playerOneSignupId) && available.has(match.playerTwoSignupId))
}

export function getNextTournamentMatchForCourt(tournament: ClubTournament, court: 1 | 2 | 3 | 4 | 5, preferredPool: number | null): TournamentMatch | null {
  return getAvailableTournamentMatchesForCourt(tournament, court)
    .filter((match) => getTournamentMatchCourtNumber(tournament, match) === court
      || (match.phase === 'pool' && preferredPool !== null && match.poolNumber === preferredPool))
    .sort((first, second) => Number(second.poolNumber === preferredPool) - Number(first.poolNumber === preferredPool)
      || (first.poolNumber ?? 0) - (second.poolNumber ?? 0) || first.bracketPosition - second.bracketPosition)[0] ?? null
}

export function getTournamentMatchRefereeSignupId(tournament: ClubTournament, match: TournamentMatch): string | null {
  if (match.inProgress) {
    return match.inProgress.refereeSignupId === undefined
      ? match.refereeSignupId ?? null
      : match.inProgress.refereeSignupId
  }
  if (match.winnerSignupId !== null) return match.refereeSignupId ?? null

  const busySignupIds = getBusyTournamentSignupIds(tournament)
  const isAvailableReferee = (signupId: string | null): signupId is string => signupId !== null
    && signupId !== match.playerOneSignupId && signupId !== match.playerTwoSignupId
    && !busySignupIds.has(signupId)
    && tournament.participants.some((participant) => participant.signupId === signupId
      && (participant.availability ?? 'ready') === 'ready')
  if (match.refereeSignupId && isAvailableReferee(match.refereeSignupId)) return match.refereeSignupId
  if (match.phase !== 'pool' || match.poolNumber === null || match.winnerSignupId !== null) return null

  const nextMatch = tournament.matches
    .filter((candidate) => candidate.phase === 'pool'
      && candidate.poolNumber === match.poolNumber
      && candidate.bracketPosition > match.bracketPosition
      && candidate.winnerSignupId === null
      && !candidate.inProgress
      && candidate.playerTwoSignupId !== null)
    .sort((first, second) => first.bracketPosition - second.bracketPosition)[0]
  const candidates = [
    ...(nextMatch ? [nextMatch.playerOneSignupId, nextMatch.playerTwoSignupId] : []),
    ...tournament.participants.filter((participant) => participant.poolNumber === match.poolNumber).map((participant) => participant.signupId),
  ]
  return candidates.find(isAvailableReferee) ?? null
}
