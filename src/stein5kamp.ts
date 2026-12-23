export function leadingPlayerIndexes(totals: readonly number[]): number[] {
  if (totals.length === 0) return []
  const highest = Math.max(...totals)
  return totals.flatMap((total, index) => total === highest ? [index] : [])
}
