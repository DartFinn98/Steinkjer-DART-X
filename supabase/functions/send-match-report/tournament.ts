type ReportPlayer = { name: string; legsWon: number }
type Participant = { signupId: string; playerName: string }
type TournamentMatch = {
  id: string
  playerOneSignupId: string
  playerTwoSignupId: string | null
  playerOneLegs: number | null
  playerTwoLegs: number | null
  winnerSignupId: string | null
  bestOfLegs: number
}

export function getTournamentSignupIds(
  report: { winnerName: string; bestOfLegs: number; players: ReportPlayer[] },
  participants: Participant[],
  matches: TournamentMatch[],
  matchId: string,
): string[] {
  const match = matches.find((item) => item.id === matchId)
  if (!match || !match.playerTwoSignupId || !match.winnerSignupId || report.players.length !== 2
    || match.bestOfLegs !== report.bestOfLegs) throw new Error('Turneringsresultatet finnes ikke.')
  const ids = [match.playerOneSignupId, match.playerTwoSignupId]
  const players = ids.map((id) => participants.find((participant) => participant.signupId === id))
  if (players.some((player) => !player)
    || players[0]?.playerName !== report.players[0].name || players[1]?.playerName !== report.players[1].name
    || match.playerOneLegs !== report.players[0].legsWon || match.playerTwoLegs !== report.players[1].legsWon
    || players.find((player) => player?.signupId === match.winnerSignupId)?.playerName !== report.winnerName) {
    throw new Error('Kampresultatet samsvarer ikke med den lagrede turneringen.')
  }
  return ids
}
