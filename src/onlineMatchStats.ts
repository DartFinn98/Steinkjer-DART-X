import { isCheckoutPossible } from './checkout.ts'
import type { VisitForStats } from './stats'

export function checkoutOpportunities(visits: VisitForStats[]): { checkouts: number; opportunities: number } {
  const legs = new Map<number, { score: number; darts: number }>()
  let checkouts = 0
  let opportunities = 0

  for (const visit of visits) {
    const leg = legs.get(visit.legNumber) ?? { score: 501, darts: 0 }
    if (isCheckoutPossible(leg.score, Math.min(3, 42 - leg.darts))) {
      opportunities += 1
      if (visit.checkout && !visit.bust) checkouts += 1
    }
    leg.darts += visit.dartsThrown
    if (!visit.bust) leg.score -= visit.total
    legs.set(visit.legNumber, leg)
  }
  return { checkouts, opportunities }
}

type TurnState = { matchId: string; ownTurn: boolean }

export function isNewOwnTurn(previous: TurnState | null, current: TurnState): boolean {
  return previous !== null && previous.matchId === current.matchId && !previous.ownTurn && current.ownTurn
}
