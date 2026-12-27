// How much drawing this device and its connection are up to. A weak or metered one draws one and a half pixels for each CSS pixel,
// without shadows or edge smoothing. `?quality=low` or `?quality=high` in the address says it outright.

type Hints = Navigator & {
  readonly deviceMemory?: number // Chromium only, rounded down to a power of two, at most 8
  readonly connection?: { readonly saveData?: boolean; readonly effectiveType?: string }
}

export function lowSpec(): boolean {
  const asked = new URLSearchParams(globalThis.location?.search).get('quality')
  if (asked === 'low' || asked === 'high') return asked === 'low'
  const { connection, deviceMemory, hardwareConcurrency } = (globalThis.navigator ?? {}) as Partial<Hints>
  return (
    connection?.saveData === true ||
    ['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '') ||
    (deviceMemory ?? 8) <= 2 ||
    (hardwareConcurrency || 8) <= 4
  )
}

/** The engine's rendering settings for this device. Phones would otherwise draw three or more pixels for each CSS pixel. */
export function rendering<Features extends { readonly shadows: boolean }>(features: Features) {
  const low = lowSpec()
  return {
    features: { ...features, shadows: features.shadows && !low },
    maxDevicePixelRatio: low ? 1.5 : 2,
    msaaSamples: low ? 1 : 4,
  }
}
