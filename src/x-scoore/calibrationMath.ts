export type Point = { x: number; y: number }
type ImageBounds = { left: number; top: number; width: number; height: number }

export function pointFromImagePosition(x: number, y: number, bounds: ImageBounds): Point {
  if (![x, y, bounds.left, bounds.top, bounds.width, bounds.height].every(Number.isFinite) || bounds.width <= 0 || bounds.height <= 0) {
    throw new RangeError('Ugyldig størrelse eller posisjon for kalibreringsbildet.')
  }
  return {
    x: Math.max(0, Math.min(100, (x - bounds.left) / bounds.width * 100)),
    y: Math.max(0, Math.min(100, (y - bounds.top) / bounds.height * 100)),
  }
}
