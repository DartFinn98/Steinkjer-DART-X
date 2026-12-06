import type { ClubSignup, ClubTournament } from './database'

export type SeasonRanking = {
  playerId: string
  playerName: string
  points: number
  matchesPlayed: number
  wins: number
  draws: number
  losses: number
  legDifference: number
  tons: number
  oneEighties: number
  highestCheckout: number
  clubEvenings: number
}

type MutableSeasonRanking = Omit<SeasonRanking, 'clubEvenings'> & {
  eventDates: Set<string>
}

function playerNameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('nb-NO')
}

export function getSeasonRanking(tournaments: ClubTournament[], signups: ClubSignup[]): SeasonRanking[] {
  const signupById = new Map(signups.map((signup) => [signup.id, signup]))
  const accountsByEventAndName = new Map<string, Set<string>>()
  for (const signup of signups) {
    if (!signup.signedUpBy) continue
    const key = `${signup.eventDate}:${playerNameKey(signup.playerName)}`
    const accounts = accountsByEventAndName.get(key) ?? new Set<string>()
    accounts.add(signup.signedUpBy)
    accountsByEventAndName.set(key, accounts)
  }

  const rankings = new Map<string, MutableSeasonRanking>()
  const orderedTournaments = [...tournaments].sort((first, second) => first.eventDate.localeCompare(second.eventDate))

  for (const tournament of orderedTournaments) {
    const participants = new Map(tournament.participants.map((participant) => {
      const signup = signupById.get(participant.signupId)
      const accountIds = accountsByEventAndName.get(`${tournament.eventDate}:${playerNameKey(participant.playerName)}`)
      const accountId = signup?.signedUpBy ?? (accountIds?.size === 1 ? Array.from(accountIds)[0] : null)
      const playerId = accountId
        ? `account:${accountId}`
        : `name:${playerNameKey(participant.playerName)}`
      const existing = rankings.get(playerId)
      if (existing) existing.playerName = participant.playerName
      else {
        rankings.set(playerId, {
          playerId,
          playerName: participant.playerName,
          points: 0,
          matchesPlayed: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          legDifference: 0,
          tons: 0,
          oneEighties: 0,
          highestCheckout: 0,
          eventDates: new Set<string>(),
        })
      }
      return [participant.signupId, playerId] as const
    }))

    for (const match of tournament.matches) {
      if (!match.playerTwoSignupId
        || match.playerOneLegs === null
        || match.playerTwoLegs === null
        || !Number.isInteger(match.playerOneLegs)
        || !Number.isInteger(match.playerTwoLegs)) continue

      const playerOneId = participants.get(match.playerOneSignupId)
      const playerTwoId = participants.get(match.playerTwoSignupId)
      if (!playerOneId || !playerTwoId) continue
      if (match.playerOneSignupId === match.playerTwoSignupId) continue
      const isDraw = match.playerOneLegs === match.playerTwoLegs
      const winnerId = match.playerOneLegs > match.playerTwoLegs ? playerOneId : playerTwoId
      if (!isDraw && match.winnerSignupId !== (match.playerOneLegs > match.playerTwoLegs
        ? match.playerOneSignupId
        : match.playerTwoSignupId)) continue

      const playerOne = rankings.get(playerOneId)!
      const playerTwo = rankings.get(playerTwoId)!
      playerOne.matchesPlayed += 1
      playerTwo.matchesPlayed += 1
      playerOne.eventDates.add(tournament.eventDate)
      playerTwo.eventDates.add(tournament.eventDate)
      playerOne.legDifference += match.playerOneLegs - match.playerTwoLegs
      playerTwo.legDifference += match.playerTwoLegs - match.playerOneLegs

      if (isDraw) {
        playerOne.points += 1
        playerTwo.points += 1
        playerOne.draws += 1
        playerTwo.draws += 1
      } else {
        const winner = rankings.get(winnerId)!
        const loser = rankings.get(winnerId === playerOneId ? playerTwoId : playerOneId)!
        winner.points += 3
        winner.wins += 1
        loser.losses += 1
      }

      for (const stats of match.playerStats ?? []) {
        const playerId = participants.get(stats.signupId)
        const player = playerId ? rankings.get(playerId) : undefined
        if (!player) continue
        player.tons += stats.tons
        player.oneEighties += stats.oneEighties
        player.highestCheckout = Math.max(player.highestCheckout, stats.highestCheckout ?? 0)
      }
    }
  }

  return Array.from(rankings.values())
    .filter((player) => player.matchesPlayed > 0)
    .map(({ eventDates, ...player }) => ({ ...player, clubEvenings: eventDates.size }))
    .sort((first, second) => second.points - first.points
      || second.wins - first.wins
      || second.legDifference - first.legDifference
      || second.oneEighties - first.oneEighties
      || first.playerName.localeCompare(second.playerName, 'nb'))
}
