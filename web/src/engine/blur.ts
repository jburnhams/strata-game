/** Blurs a picture as a lens does what is behind the thing it looks at: bright spots spread the most. `radius` is in pixels, and
 * `solid` is how much of what is under it the result hides, from 0 to 1. The pixels are RGBA, a byte each. */
export function blurred(pixels: ArrayLike<number>, width: number, height: number, radius: number, solid = 1): Uint8Array {
  const light = new Float32Array(width * height * 3)
  for (let i = 0; i < width * height; i += 1) for (let c = 0; c < 3; c += 1) light[i * 3 + c] = (pixels[i * 4 + c]! / 255) ** 3 // light adds up, not what stands for it
  const spare = new Float32Array(light.length)
  // Twice over each way is round enough, and costs the same for any radius.
  for (let again = 0; again < 2; again += 1) {
    smear(light, spare, width, height, 1, width, radius)
    smear(spare, light, height, width, width, 1, radius)
  }
  const out = new Uint8Array(width * height * 4)
  for (let i = 0; i < width * height; i += 1) {
    for (let c = 0; c < 3; c += 1) out[i * 4 + c] = Math.round(Math.cbrt(Math.max(0, light[i * 3 + c]!)) * 255)
    out[i * 4 + 3] = Math.round(solid * 255)
  }
  return out
}

/** Each pixel becomes the mean of those within `radius` along its line. The edges go on as they end. */
function smear(from: Float32Array, to: Float32Array, long: number, lines: number, step: number, next: number, radius: number) {
  const share = 1 / (2 * radius + 1)
  for (let line = 0; line < lines; line += 1)
    for (let c = 0; c < 3; c += 1) {
      const at = (n: number) => (line * next + Math.max(0, Math.min(long - 1, n)) * step) * 3 + c
      let sum = 0
      for (let n = -radius; n <= radius; n += 1) sum += from[at(n)]!
      for (let n = 0; n < long; n += 1) {
        to[at(n)] = sum * share
        sum += from[at(n + radius + 1)]! - from[at(n - radius)]!
      }
    }
}
