import type { GameMode } from './GameSelection'

export type ColorPair = { background: string; text: string }

export type ScoreboardColors = {
  player: ColorPair | null
  board: ColorPair | null
}

export const DEFAULT_SCOREBOARD_COLORS: ScoreboardColors = { player: null, board: null }

export function boardColorsForGame(mode: GameMode, colors: ColorPair | null): ColorPair | null {
  return mode === 'cricket' || mode === 'stein5kamp' || mode === 'steinkjerduell' ? null : colors
}

export function contrastRatio({ background, text }: ColorPair): number {
  const luminance = (color: string) => {
    const components = [1, 3, 5].map((index) => {
      const value = parseInt(color.slice(index, index + 2), 16) / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * components[0] + 0.7152 * components[1] + 0.0722 * components[2]
  }
  const first = luminance(background)
  const second = luminance(text)
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

export function uniquePlayerColors(rows: { playerId: string; colors: ColorPair }[]): Record<string, ColorPair> {
  const result = new Map<string, ColorPair>()
  const duplicates = new Set<string>()
  for (const row of rows) {
    if (result.has(row.playerId)) duplicates.add(row.playerId)
    else result.set(row.playerId, row.colors)
  }
  for (const id of duplicates) result.delete(id)
  return Object.fromEntries(result)
}

export function resolvePlayerColors(
  name: string,
  signupId: string | null | undefined,
  playerColors: Record<string, ColorPair>,
  signupColors: Record<string, ColorPair | null>,
): ColorPair | undefined {
  if (signupId && Object.prototype.hasOwnProperty.call(signupColors, signupId)) return signupColors[signupId] ?? undefined
  const playerId = name.trim().toLowerCase()
  return Object.prototype.hasOwnProperty.call(playerColors, playerId) ? playerColors[playerId] : undefined
}
