// How much drawing this device and its connection are up to. A capable one draws in full, with soft shadows, warm light and
// glow. A weak or metered one, or one seen to be slow, draws one and a half pixels for each CSS pixel, without them. `?quality=low` or `?quality=high` in the address says it outright.

import { pictureChoice } from './picture-choice'

type Hints = Navigator & {
  readonly deviceMemory?: number // Chromium only, rounded down to a power of two, at most 8
  readonly connection?: { readonly saveData?: boolean; readonly effectiveType?: string }
}

const SLOW = 'strata-game.slow'

/** Remembers, for as long as the tab is open, that this device could not keep up. */
export function tooSlow() {
  try {
    sessionStorage.setItem(SLOW, '1')
  } catch {
    // Storage is blocked: the next canvas tries in full again.
  }
}

function slowed(): boolean {
  try {
    return sessionStorage.getItem(SLOW) === '1'
  } catch {
    return false
  }
}

/** Watches the seconds between frames, and says so if a device drawing in full averages under 28 a second. */
export function frameWatch(): (dt: number) => void {
  let [count, total] = [0, 0]
  return dt => {
    // A pause, such as another tab, is not slowness. Nor is the first second, while things are still being made.
    if (dt > 0.25 || count < 0) return
    count += 1
    if (count <= 60) return
    total += dt
    if (count < 180) return
    if (total / 120 > 1 / 28 && !lowSpec()) tooSlow()
    count = -1
  }
}

export function lowSpec(): boolean {
  const asked = new URLSearchParams(globalThis.location?.search).get('quality')
  if (asked === 'low' || asked === 'high') return asked === 'low'
  const { connection, deviceMemory, hardwareConcurrency } = (globalThis.navigator ?? {}) as Partial<Hints>
  return (
    connection?.saveData === true ||
    ['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '') ||
    (deviceMemory ?? 8) <= 2 ||
    // Safari says 4 for most iPhones, whatever they have, so only fewer than that tells anything.
    (hardwareConcurrency || 8) < 4 ||
    slowed()
  )
}

/** The engine's rendering settings for this device. Phones would otherwise draw three or more pixels for each CSS pixel. A painted
 * picture gets no more than one and a half anywhere: the brush is wider than that, so finer ones cost and do not show. A
 * finish that keeps every dot asks for it `fine`. */
export function rendering<Features extends { readonly shadows: boolean; readonly postProcessing?: boolean }>(
  features: Features,
  fine = !features.postProcessing,
) {
  const low = lowSpec()
  // The chosen height is of a picture that fills the screen. The window can grow while a game is open, as at full screen, and
  // the engine takes this once, so it is worked out from the screen.
  const most = low || !fine ? 1.5 : 2
  const { height } = pictureChoice()
  // Its shorter side, which is its height on a wide screen and stays the same when a tablet is turned.
  const tall = Math.min(globalThis.screen?.width || Infinity, globalThis.screen?.height || Infinity)
  return {
    features: { ...features, shadows: features.shadows && !low },
    maxDevicePixelRatio: height && tall < Infinity ? Math.min(most, height / tall) : most,
    msaaSamples: low ? 1 : 4,
  }
}
