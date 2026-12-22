import type { SavedMatch } from './database'

export const DUEL_TARGETS = [16, 20, 8, 10, 12, 4, 2] as const
export type DuelTarget = typeof DUEL_TARGETS[number]
export type DuelScore = { target: DuelTarget; visits: [number, number, number] }

export function getDuelHistory(matches: SavedMatch[], name: string): DuelScore[] {
  const key = name.trim().toLocaleLowerCase('nb-NO')
  return [...matches]
    .filter((match) => match.gameMode === 'steinkjerduell')
    .sort((a, b) => b.playedAt.localeCompare(a.playedAt))
    .flatMap((match) => match.players.filter((player) => player.name.trim().toLocaleLowerCase('nb-NO') === key)
      .flatMap((player) => {
        const score = player.duelScore
        return score && DUEL_TARGETS.some((target) => target === score.target)
          && Array.isArray(score.visits) && score.visits.length === 3 && score.visits.every((hits) => Number.isInteger(hits) && hits >= 0 && hits <= 3)
          ? [score] : []
      }))
}

export function chooseDuelTarget(history: DuelScore[]): DuelTarget {
  for (const target of DUEL_TARGETS) {
    if (history.filter((score) => score.target === target).length < 2) return target
  }
  return DUEL_TARGETS.reduce((weakest, target) => {
    const average = (value: DuelTarget) => {
      const scores = history.filter((score) => score.target === value)
      return scores.reduce((sum, score) => sum + score.visits.reduce((total, hits) => total + hits, 0), 0) / scores.length
    }
    return average(target) < average(weakest) ? target : weakest
  })
}
