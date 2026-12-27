// Explicit coordinate conversions between Strata's canonical right-handed Y-up metre space (`+Z` front),
// external right-handed Z-up sources (SimReady, Scene Synthesizer, Blender, GIS ENU), and `ignifx` / Babylon Lite's
// left-handed Y-up runtime (ADR-0011, which mirrors X via `__root__` scale `(-1, 1, 1)`).

export type Vec3Tuple = readonly [x: number, y: number, z: number]

export type UsableVolume = {
  readonly center: Vec3Tuple
  readonly size: Vec3Tuple
}

/** Canonical RH Y-up -> `ignifx` LH Y-up (mirrors X). */
export function canonicalToEnginePos(pos: Vec3Tuple): Vec3Tuple {
  return [-pos[0], pos[1], pos[2]]
}

/** `ignifx` LH Y-up -> canonical RH Y-up (mirrors X; involution). */
export function engineToCanonicalPos(pos: Vec3Tuple): Vec3Tuple {
  return [-pos[0], pos[1], pos[2]]
}

/** External RH Z-up (`+Z` up) -> canonical RH Y-up (`+Y` up, rotating -90° around X). */
export function zUpToCanonicalPos(pos: Vec3Tuple): Vec3Tuple {
  return [pos[0], pos[2], -pos[1]]
}

/** Canonical RH Y-up (`+Y` up) -> external RH Z-up (`+Z` up, rotating +90° around X). */
export function canonicalToZUpPos(pos: Vec3Tuple): Vec3Tuple {
  return [pos[0], -pos[2], pos[1]]
}

/** Canonical yaw around +Y (RH degrees) -> `ignifx` LH yaw around +Y (degrees). */
export function canonicalYawToEngineDeg(yawDeg: number): number {
  return -yawDeg
}

/** Canonical joint slide/hinge axis -> `ignifx` LH axis (X flips sign under X-mirror). */
export function canonicalAxisToEngine(axis: Vec3Tuple): Vec3Tuple {
  return [-axis[0], axis[1], axis[2]]
}

/** Canonical revolute hinge limits `[lo, hi]` -> `ignifx` LH limits (reverses angle direction). */
export function canonicalHingeLimitsToEngine(lower: number, upper: number): readonly [number, number] {
  return [-upper, -lower]
}

/** Returns true when `localPos` lies inside (or on the boundary of) `volume` in the same local frame. */
export function isPointInsideVolume(localPos: Vec3Tuple, volume: UsableVolume): boolean {
  const eps = 1e-9
  const [px, py, pz] = localPos
  const [cx, cy, cz] = volume.center
  const [sx, sy, sz] = volume.size
  return Math.abs(px - cx) <= sx * 0.5 + eps && Math.abs(py - cy) <= sy * 0.5 + eps && Math.abs(pz - cz) <= sz * 0.5 + eps
}
