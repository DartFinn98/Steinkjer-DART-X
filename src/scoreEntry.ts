export function parseVisitTotal(value: string): number | null {
  const expression = value.trim()
  if (!/^\d+(?:\s*\+\s*\d+){0,2}$/.test(expression)) return null
  const total = expression.split('+').reduce((sum, part) => sum + Number(part.trim()), 0)
  return Number.isSafeInteger(total) && total <= 180 ? total : null
}

export function previewVisit(value: string, score: number, manualBust: boolean): string | null {
  const expression = value.trim().replace(/\+\s*$/, '').trim()
  const total = parseVisitTotal(expression)
  if (total === null) return null
  const remaining = score - total
  if (manualBust || remaining < 0 || remaining === 1) return `${total} poeng · bust · ${score} igjen`
  if (remaining === 0) return `${total} poeng · 0 igjen · utgang må bekreftes`
  return `${total} poeng · ${remaining} igjen`
}

export function needsCheckoutDeclaration(value: string, score: number | undefined, doubleOut: boolean, bust: boolean): boolean {
  return score !== undefined && parseVisitTotal(value) === score && !doubleOut && !bust
}
