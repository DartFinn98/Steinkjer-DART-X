export type Hit = {
  code: string
  label: string
  points: number
  double: boolean
}

export const hitOptions: Hit[] = [
  { code: 'miss', label: 'Bom', points: 0, double: false },
  ...Array.from({ length: 20 }, (_, index) => {
    const number = index + 1
    return [
      { code: `S${number}`, label: `Enkel ${number}`, points: number, double: false },
      { code: `D${number}`, label: `Dobbel ${number}`, points: number * 2, double: true },
      { code: `T${number}`, label: `Trippel ${number}`, points: number * 3, double: false },
    ]
  }).flat(),
  { code: 'S25', label: 'Ytre bull', points: 25, double: false },
  { code: 'D25', label: 'Bull', points: 50, double: true },
]

export type VisitResult = {
  status: 'pending' | 'ready' | 'bust' | 'checkout' | 'invalid'
  remaining: number
  total: number
}

export function evaluateVisit(start: number, hits: readonly Hit[]): VisitResult {
  if (hits.length > 3) return { status: 'invalid', remaining: start, total: 0 }
  let remaining = start
  let total = 0
  for (const [index, hit] of hits.entries()) {
    remaining -= hit.points
    total += hit.points
    if (remaining < 0 || remaining === 1 || (remaining === 0 && !hit.double)) {
      return { status: index === hits.length - 1 ? 'bust' : 'invalid', remaining: start, total: 0 }
    }
    if (remaining === 0) {
      return { status: index === hits.length - 1 ? 'checkout' : 'invalid', remaining: 0, total }
    }
  }
  return { status: hits.length === 3 ? 'ready' : 'pending', remaining, total }
}
