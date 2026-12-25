export function leadingPlayerIndexes(totals: readonly number[]): number[] {
  if (totals.length === 0) return []
  const highest = Math.max(...totals)
  return totals.flatMap((total, index) => total === highest ? [index] : [])
}

export function fiveKampOrderFromStarter(playerCount: number, starter: number): number[] {
  return Array.from({ length: playerCount }, (_, index) => (starter + index) % playerCount)
}

export function drawFiveKampPlayer(order: readonly number[], remaining: readonly number[], chosenPosition: number): { order: number[]; rotation: number } {
  const nextOrder = [...order, remaining[chosenPosition]]
  if (remaining.length === 2) nextOrder.push(remaining[1 - chosenPosition])
  return { order: nextOrder, rotation: 1800 + 360 - (chosenPosition + 0.5) * 360 / remaining.length }
}

export function nextFiveKampTurn(available: readonly (readonly boolean[])[], player: number, round: number): { player: number; round: number } | null {
  const playerCount = available.length
  const roundCount = Math.max(0, ...available.map((rounds) => rounds.length))
  for (let position = round * playerCount + player + 1; position < roundCount * playerCount; position += 1) {
    const nextPlayer = position % playerCount
    const nextRound = Math.floor(position / playerCount)
    if (available[nextPlayer][nextRound]) return { player: nextPlayer, round: nextRound }
  }
  return null
}
