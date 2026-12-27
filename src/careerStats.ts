import type { SavedMatch } from './database'
import { summarizePlayer } from './stats.ts'
import type { VisitForStats } from './stats'

export type OnlineCareerMatch = {
  id: string
  player_one: string
  player_two: string
  winner: string | null
  status: string
  visits: (Omit<VisitForStats, 'darts'> & { player: string })[]
}

export function summarizeCareer(matches: SavedMatch[], playerId: string | null, onlineMatches: OnlineCareerMatch[], userId: string) {
  const playerNameKey = playerId?.trim().toLowerCase()
  const appearances = playerNameKey ? matches.flatMap((match) => {
    const player = match.players.find((candidate) => candidate.name.trim().toLowerCase() === playerNameKey)
    return player ? [{ match, player }] : []
  }) : []
  const wins = appearances.filter(({ match, player }) => {
    if (match.winnerName === player.name) return true
    if (!player.teamId) return false
    const teamName = match.players
      .filter((teammate) => teammate.teamId === player.teamId)
      .map((teammate) => teammate.name)
      .join(' + ')
    return teamName !== '' && match.winnerName === teamName
  }).length
  const archivedIds = new Set(appearances.map(({ match }) => match.id))
  const onlineAppearances = onlineMatches
    .filter((match) => match.status === 'finished' && (match.player_one === userId || match.player_two === userId) && !archivedIds.has(match.id))
    .map((match) => ({
      match,
      player: summarizePlayer({
        id: userId, name: '', score: 0,
        visits: match.visits.filter((visit) => visit.player === userId).map((visit) => ({ ...visit, darts: null })),
      }, 0),
    }))
  const allPlayers = [...appearances, ...onlineAppearances].map(({ player }) => player)
  const dartsThrown = allPlayers.reduce((total, player) => total + (player.dartsThrown ?? 0), 0)
  const pointsScored = allPlayers.reduce((total, player) => total + (player.pointsScored ?? 0), 0)

  return {
    matches: allPlayers.length,
    wins: wins + onlineAppearances.filter(({ match }) => match.winner === userId).length,
    average3: dartsThrown > 0 ? (pointsScored / dartsThrown) * 3 : 0,
    dartsThrown,
    tons: allPlayers.reduce((total, player) => total + (player.tons ?? 0), 0),
    oneEighties: allPlayers.reduce((total, player) => total + (player.oneEighties ?? 0), 0),
    highestVisit: Math.max(0, ...allPlayers.map((player) => player.highestVisit ?? 0)),
  }
}
