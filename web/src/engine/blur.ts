/** How much light each byte of a picture stands for, roughly its cube, and back again, looked up as it is far quicker than
 * working it out for every dot. */
const LIGHT = Float32Array.from({ length: 256 }, (_, byte) => (byte / 255) ** 3)
const BYTE = Uint8Array.from({ length: 65536 }, (_, light) => Math.round(Math.cbrt(light / 65535) * 255))

/** Blurs a picture as a lens does what is behind the thing it looks at: bright spots spread the most. `radius` is in pixels, and
 * `solid` is how much of what is under it the result hides, from 0 to 1. The pixels are RGBA, a byte each. */
export function blurred(pixels: ArrayLike<number>, width: number, height: number, radius: number, solid = 1): Uint8Array {
  const light = new Float32Array(width * height * 3)
  for (let i = 0; i < width * height; i += 1) for (let c = 0; c < 3; c += 1) light[i * 3 + c] = LIGHT[pixels[i * 4 + c]!]! // light adds up, not what stands for it
  const spare = new Float32Array(light.length)
  // Twice over each way is round enough, and costs the same for any radius.
  for (let again = 0; radius > 0 && again < 2; again += 1) {
    smear(light, spare, width, height, 3, width * 3, radius)
    smear(spare, light, height, width, width * 3, 3, radius)
  }
  const out = new Uint8Array(width * height * 4)
  const alpha = Math.round(solid * 255)
  for (let i = 0; i < width * height; i += 1) {
    for (let c = 0; c < 3; c += 1) out[i * 4 + c] = BYTE[Math.max(0, Math.min(65535, Math.round(light[i * 3 + c]! * 65535)))]!
    out[i * 4 + 3] = alpha
  }
  return out
}

/** Each pixel becomes the mean of those within `radius` along its line. The edges go on as they end. `step` and `next` are how
 * far apart in the list two dots along a line are, and two lines. */
function smear(from: Float32Array, to: Float32Array, long: number, lines: number, step: number, next: number, radius: number) {
  const share = 1 / (2 * radius + 1)
  const end = long - 1
  for (let line = 0; line < lines; line += 1)
    for (let c = 0; c < 3; c += 1) {
      const start = line * next + c
      let sum = 0
      for (let n = -radius; n <= radius; n += 1) sum += from[start + (n < 0 ? 0 : n > end ? end : n) * step]!
      for (let n = 0; n < long; n += 1) {
        to[start + n * step] = sum * share
        const come = n + radius + 1
        const go = n - radius
        sum += from[start + (come > end ? end : come) * step]! - from[start + (go < 0 ? 0 : go) * step]!
      }
    }
}

/** Blur that grows with distance. `layers` are photos of one scene from one place, each through a lens that starts further back
 * than the last, and `radii` how far each is blurred. Where the next lens sees something else, what this one saw lies between
 * the two, so it takes this blur; elsewhere the dot is further off, and takes a later one. */
export function graded(layers: readonly ArrayLike<number>[], width: number, height: number, radii: readonly number[], solid = 1) {
  const last = layers.length - 1
  const out = blurred(layers[last]!, width, height, radii[last]!, solid)
  const mask = new Float32Array(width * height * 3)
  const soft = new Float32Array(mask.length)
  for (let k = last - 1; k >= 0; k -= 1) {
    const here = layers[k]!
    const beyond = layers[k + 1]!
    for (let n = 0; n < width * height; n += 1) {
      const i = n * 4
      const differs = Math.abs(here[i]! - beyond[i]!) + Math.abs(here[i + 1]! - beyond[i + 1]!) + Math.abs(here[i + 2]! - beyond[i + 2]!)
      mask[n * 3] = differs > 10 ? 1 : 0 // more than a flicker of the light
    }
    smear(mask, soft, width, height, 3, width * 3, 1) // so that one blur fades into the next
    smear(soft, mask, height, width, width * 3, 3, 1)
    const near = blurred(here, width, height, radii[k]!, solid)
    for (let i = 0; i < out.length; i += 4) {
      const m = mask[(i / 4) * 3]!
      for (let c = 0; c < 3; c += 1) out[i + c] = Math.round(out[i + c]! * (1 - m) + near[i + c]! * m)
    }
  }
  return out
}

/** Bends what is in a box of the picture as thick glass does what is seen through it: a little larger in the middle, and drawn
 * in from outside, squeezed, at the sides. The box is in pixels, and may run off the picture. */
export function bent(
  pixels: Uint8Array,
  width: number,
  height: number,
  box: readonly [left: number, top: number, right: number, bottom: number],
) {
  const [left, top, right, bottom] = box
  const middle = (left + right) / 2
  const half = (right - left) / 2
  const row = new Uint8Array(width * 4)
  for (let y = Math.max(0, Math.ceil(top)); y < Math.min(height, bottom); y += 1) {
    row.set(pixels.subarray(y * width * 4, (y + 1) * width * 4))
    for (let x = Math.max(0, Math.ceil(left)); x < Math.min(width, right); x += 1) {
      const u = (x - middle) / half
      const from = Math.max(0, Math.min(width - 1, middle + half * u * (0.8 + 0.5 * u ** 6)))
      const whole = Math.floor(from)
      const next = Math.min(width - 1, whole + 1)
      for (let c = 0; c < 4; c += 1)
        pixels[(y * width + x) * 4 + c] = Math.round(row[whole * 4 + c]! * (1 - from + whole) + row[next * 4 + c]! * (from - whole))
    }
  }
}
