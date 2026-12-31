import {
  type EtchGlbOptions,
  etchModelUrl,
  type WorldBuildingMeta,
  type WorldDistrictSlice,
  type WorldFixture,
  type WorldInteriorPayload,
  type WorldItemInstance,
  type WorldPlacedBuilding,
  type WorldPlacedFixture,
} from '../../api'
import {
  type Block,
  canonicalAxisToEngine,
  canonicalToEnginePos,
  canonicalYawToEngineDeg,
  createFloatingOrigin,
  createLodController,
  type DetailLevel,
  engineToCanonicalPos,
  type FloatingOriginShift,
  type Lamp,
  lowSpec,
  type Vec3Tuple,
  type WorldScene,
} from '../../engine'
import { batch, shell as bakeryShell } from '../../bakery'
import { bramble, DEFAULT_WARE_COLOUR, hangLanterns, placed, POTION_SHOP, shell as potionShell } from '../../potion-shop'
import { openWarehouse, stockWarehouse, SUN, WAREHOUSE_DROP, warehousePictures } from '../../warehouse'
import { createSkyRig, dayAt, type DayLight, type SkyLocation } from '../../town'
import { activeChunkKeysForCamera, chunkKey, type ExplorerMode } from './navigation'

// Builds Market World exteriors (full Etch GLBs up close, distance-based coarse LODs afar, shared UK sky)
// and lazy-loaded interiors on `WorldScene`. All canonical RH Y-up coordinates pass through `frames.ts`.

export type ExteriorSceneController = {
  readonly applySky: (minutes: number, location: SkyLocation) => DayLight
  readonly stepFrame: (mode?: ExplorerMode) => FloatingOriginShift
  readonly syncView: (mode: ExplorerMode) => void
  readonly originOffset: () => Vec3Tuple
  readonly dispose: () => void
}

export type InteriorSceneController = {
  /** Moves what moves in the room, if anything does. */
  readonly step?: ((dt: number) => void) | undefined
  setOpenness: (fixtureId: string, openness01: number) => void
}

const SURFACE_COLOURS: Readonly<Record<string, string>> = {
  grass: '#6b9454',
  cobble: '#a49d91',
  road: '#545861',
  water: '#4c86b3',
  bridge: '#c9bfb0',
  park: '#5c8c4a',
  plaza: '#b8b1a3',
  sand: '#d8c599',
  cliff: '#7c7770',
  pitch: '#4d8a3f',
}

/** The clock tower model's four clocks, the axis their hands turn about, and clockwise sign from in front. */
const TOWER_CLOCKS = [
  ['clock_nz', 'z', 1],
  ['clock_pz', 'z', -1],
  ['clock_nx', 'x', 1],
  ['clock_px', 'x', -1],
] as const
const HOUR_HAND_MADE_AT = 300 // hour hand points at 10 o'clock as authored; minute hand points at 12
const minuteHandAt = (minutes: number) => (minutes % 60) * 6
const hourHandAt = (minutes: number) => ((minutes % 720) / 720) * 360

function addBuildingStandIn(scene: WorldScene, b: WorldPlacedBuilding, meta: WorldBuildingMeta, parent: Block): void {
  const [w, h, d] = b.size_m
  scene.add('box', { on: parent, at: [0, h * 0.5, 0], size: [w, h, d], colour: meta.wall_colour })
  // Front door on canonical +Z (unchanged sign in LH Y-up).
  scene.add('box', { on: parent, at: [0, 1.05, d * 0.5 + 0.04], size: [1.15, 2.1, 0.1], colour: meta.trim_colour })
  // Two simple front windows flanking or above the door.
  scene.add('box', { on: parent, at: [-w * 0.28, h * 0.62, d * 0.5 + 0.04], size: [0.95, 1.05, 0.08], colour: '#f2dba0', glow: 0.25 })
  scene.add('box', { on: parent, at: [w * 0.28, h * 0.62, d * 0.5 + 0.04], size: [0.95, 1.05, 0.08], colour: '#f2dba0', glow: 0.25 })

  if (meta.roof_style === 'spire') {
    scene.add('cone', { on: parent, at: [0, h + 2.4, 0], size: [w * 1.05, 4.8, d * 1.05], colour: meta.roof_colour })
    scene.add('ball', { on: parent, at: [0, h * 0.78, d * 0.5 + 0.08], size: [1.5, 1.5, 0.15], colour: '#f6f2e8', glow: 0.45 })
  } else if (meta.roof_style === 'flat') {
    scene.add('box', { on: parent, at: [0, h + 0.25, 0], size: [w + 0.3, 0.5, d + 0.3], colour: meta.roof_colour })
  } else {
    scene.add('cone', { on: parent, at: [0, h + 1.4, 0], size: [w * 1.12, 2.8, d * 1.12], colour: meta.roof_colour })
  }
}

function addFixtureStandIn(scene: WorldScene, fixture: WorldPlacedFixture, on: Block, lampBulbs: Block[]): void {
  if (fixture.fixture_type === 'lamp') {
    scene.add('post', { on, at: [0, 1.6, 0], size: [0.16, 3.2, 0.16], colour: '#2d3138' })
    lampBulbs.push(scene.add('ball', { on, at: [0, 3.3, 0], size: [0.45, 0.45, 0.45], colour: '#ffd480', glow: 0.2 }))
  } else if (fixture.fixture_type === 'tree') {
    const s = fixture.size_m[1] / 5.0
    scene.add('post', { on, at: [0, 1.0 * s, 0], size: [0.45 * s, 2.0 * s, 0.45 * s], colour: '#6b492b' })
    scene.add('ball', { on, at: [0, 2.8 * s, 0], size: [2.6 * s, 2.8 * s, 2.6 * s], colour: '#467a3e' })
  } else if (fixture.fixture_type === 'bush') {
    const s = fixture.size_m[1] / 1.1
    scene.add('ball', { on, at: [0, 0.42 * s, 0], size: [1.5 * s, 0.9 * s, 1.4 * s], colour: '#3e7338' })
    scene.add('ball', { on, at: [0.35 * s, 0.36 * s, 0.25 * s], size: [0.85 * s, 0.7 * s, 0.85 * s], colour: '#4d8a44' })
  } else if (fixture.fixture_type === 'bench') {
    scene.add('box', { on, at: [0, 0.42, 0], size: [1.5, 0.12, 0.45], colour: '#7f5434' })
    scene.add('box', { on, at: [0, 0.72, -0.2], size: [1.5, 0.36, 0.08], colour: '#7f5434' })
  } else if (fixture.fixture_type === 'fountain') {
    scene.add('post', { on, at: [0, 0.35, 0], size: [2.6, 0.7, 2.6], colour: '#b8b2a7' })
    scene.add('post', { on, at: [0, 0.48, 0], size: [2.1, 0.5, 2.1], colour: '#5aa2cc' })
    scene.add('post', { on, at: [0, 1.0, 0], size: [0.45, 1.4, 0.45], colour: '#c5bfb3' })
  } else if (fixture.fixture_type === 'bollard') {
    scene.add('post', { on, at: [0, 0.46, 0], size: [0.24, 0.92, 0.24], colour: '#2d3138' })
  } else if (fixture.fixture_type === 'hedgerow') {
    scene.add('box', { on, at: [0, 0.64, 0], size: [2.85, 1.28, 0.66], colour: '#3e6e36' })
  } else {
    scene.add('post', { on, at: [0, 0.75, 0], size: [0.48, 1.5, 0.48], colour: '#bc2828' })
  }
}

/** Choose Etch `?normalize=` and `?max_texture=` limits by town detail tier, LOD level, device capability, and scope. */
export function etchGlbBudget(
  complexity: number,
  level: DetailLevel,
  isLowSpec: boolean,
  scope: 'exterior' | 'interior' = 'exterior',
): EtchGlbOptions {
  if (complexity <= 1) {
    return { normalize: true, maxTexture: scope === 'interior' ? 256 : 128 }
  }
  if (isLowSpec) {
    const cap =
      complexity <= 2
        ? scope === 'interior'
          ? 256
          : level === 'full'
            ? 256
            : 128
        : complexity >= 4
          ? level === 'full'
            ? 512
            : 256
          : scope === 'interior'
            ? 512
            : level === 'full'
              ? 256
              : 128
    return { normalize: true, maxTexture: cap }
  }
  if (complexity === 2) {
    return { normalize: true, maxTexture: level === 'full' ? 512 : 256 }
  }
  if (scope === 'interior') return {}
  if (complexity >= 4) {
    return level === 'full' ? {} : { normalize: true, maxTexture: 512 }
  }
  return { normalize: true, maxTexture: level === 'full' ? 512 : 256 }
}

export function buildTownExterior(scene: WorldScene, slice: WorldDistrictSlice): ExteriorSceneController {
  scene.clear()
  scene.clearPickTargets()
  const weakGpu = lowSpec()
  const finest: DetailLevel = weakGpu ? 'medium' : 'full'
  const lod = createLodController(scene)
  const origin = createFloatingOrigin(48)
  const worldRoot = scene.group()
  const chunkGroups = new Map<string, Block>()
  const lamps: { lamp: Lamp; base: Vec3Tuple }[] = []
  const lampBulbs: Block[] = []
  const pickBases: { id: string; chunk: string; center: Vec3Tuple; size: Vec3Tuple }[] = []
  let activeChunks: Set<string> | null = null
  let lastActiveKey = 'all'
  let currentMinutes = 660
  let turnHands = (_minutes: number) => {}
  const chunkSize = slice.chunk_size_m

  const chunkParent = (x: number, z: number): Block => {
    const key = chunkKey(Math.floor(x / chunkSize), Math.floor(z / chunkSize))
    let group = chunkGroups.get(key)
    if (!group) {
      group = scene.group(worldRoot)
      chunkGroups.set(key, group)
    }
    return group
  }

  const registerTargets = (ox: number, oz: number) => {
    scene.clearPickTargets()
    for (const t of pickBases) {
      if (activeChunks !== null && !activeChunks.has(t.chunk)) continue
      scene.registerPickTarget({
        id: t.id,
        kind: 'building',
        center: [t.center[0] - ox, t.center[1], t.center[2] - oz],
        size: t.size,
      })
    }
  }

  const applyOrigin = (ox: number, oz: number) => {
    worldRoot.place(-ox, 0, -oz)
    for (const entry of lamps) entry.lamp.place(entry.base[0] - ox, entry.base[1], entry.base[2] - oz)
  }

  const syncChunksAndTargets = (mode: ExplorerMode, worldEye: Vec3Tuple, ox: number, oz: number, forceTargets: boolean) => {
    const nextActive =
      mode === 'street'
        ? activeChunkKeysForCamera(engineToCanonicalPos(worldEye)[0], engineToCanonicalPos(worldEye)[2], 2, chunkSize)
        : null
    const nextKey = nextActive === null ? 'all' : [...nextActive].sort().join('|')
    for (const [key, group] of chunkGroups) group.visible(nextActive === null || nextActive.has(key))
    activeChunks = nextActive
    if (forceTargets || nextKey !== lastActiveKey) {
      lastActiveKey = nextKey
      registerTargets(ox, oz)
    }
    lod.update(worldEye)
  }

  // Wide unshadowed countryside skirt so the horizon meets the sky dome cleanly.
  scene.add('box', {
    on: worldRoot,
    colour: '#4d6a3c',
    at: [0, -0.25, 0],
    size: [320, 0.1, 320],
    castShadows: false,
    receiveShadows: false,
  })

  for (const patch of slice.town.grid.patches) {
    const pos = canonicalToEnginePos([patch.x, patch.y - 0.05, patch.z])
    scene.add('box', {
      on: worldRoot,
      at: pos,
      size: [patch.width_m, 0.1, patch.depth_m],
      colour: SURFACE_COLOURS[patch.surface]!,
    })
  }

  for (const b of slice.town.buildings) {
    const meta = slice.buildings_meta[b.id]!
    const [w, h, d] = b.size_m
    const isTower = b.id === 'clock_tower'
    lod.add({
      on: chunkParent(b.x, b.z),
      at: canonicalToEnginePos([b.x, b.y, b.z]),
      turn: canonicalYawToEngineDeg(b.yaw_deg),
      scale: meta.asset_hint.model_scale,
      supportsLod: meta.asset_hint.supports_lod,
      urlFor: level =>
        etchModelUrl(
          b.asset.etch_name!,
          b.asset.variant,
          level,
          '',
          '',
          b.asset.part_colours,
          b.asset.part_materials,
          etchGlbBudget(slice.complexity, level, weakGpu, 'exterior'),
        ),
      finest,
      onLoad: isTower
        ? (_level, model) => {
            turnHands = minutes => {
              for (const [clock, axis, way] of TOWER_CLOCKS) {
                model.turnPart(`${clock}.minute_hand`, axis, way * minuteHandAt(minutes))
                model.turnPart(`${clock}.hour_hand`, axis, way * (hourHandAt(minutes) - HOUR_HAND_MADE_AT))
              }
            }
            turnHands(currentMinutes)
          }
        : undefined,
      instead: on => addBuildingStandIn(scene, b, meta, on),
    })

    const rad = (b.yaw_deg * Math.PI) / 180
    const hw = w * Math.abs(Math.cos(rad)) + d * Math.abs(Math.sin(rad))
    const hd = w * Math.abs(Math.sin(rad)) + d * Math.abs(Math.cos(rad))
    pickBases.push({
      id: b.id,
      chunk: chunkKey(Math.floor(b.x / chunkSize), Math.floor(b.z / chunkSize)),
      center: canonicalToEnginePos([b.x, h * 0.5, b.z]),
      size: [hw, h + 1.5, hd],
    })
  }
  registerTargets(0, 0)

  for (const fixture of slice.town.fixtures) {
    const hint = slice.fixture_hints[fixture.id]!
    const sizeScale =
      fixture.fixture_type === 'tree' ? fixture.size_m[1] / 5.0 : fixture.fixture_type === 'bush' ? fixture.size_m[1] / 1.1 : 1
    const base = canonicalToEnginePos([fixture.x, fixture.y, fixture.z])
    lod.add({
      on: chunkParent(fixture.x, fixture.z),
      at: base,
      turn: canonicalYawToEngineDeg(fixture.yaw_deg),
      scale: hint.model_scale * sizeScale,
      supportsLod: hint.supports_lod,
      urlFor: level =>
        etchModelUrl(
          fixture.asset!.etch_name!,
          fixture.asset!.variant,
          level,
          '',
          '',
          fixture.asset!.part_colours,
          fixture.asset!.part_materials,
          etchGlbBudget(slice.complexity, level, weakGpu, 'exterior'),
        ),
      finest,
      instead: on => addFixtureStandIn(scene, fixture, on, lampBulbs),
    })
    if (fixture.fixture_type === 'lamp') {
      const basePos: Vec3Tuple = [base[0], 3.3, base[2]]
      lamps.push({ lamp: scene.lamp({ at: basePos, colour: '#ffcf7a', strength: 0, reach: 14 }), base: basePos })
    }
  }

  const skyRig = createSkyRig(scene)
  let lastLight: DayLight | null = null
  lod.update(scene.cameraEye())

  return {
    applySky: (minutes, location) => {
      currentMinutes = minutes
      const light = dayAt(minutes, location)
      lastLight = light
      scene.setSky(light.skyHex)
      scene.setSun({
        at: light.sunAt,
        intensity: light.sunIntensity,
        colour: light.sunColour,
        skyColour: light.skyColour,
        skyIntensity: light.skyIntensity,
        groundColour: light.groundColour,
      })
      skyRig.update(light, scene.cameraEye())
      for (const entry of lamps) entry.lamp.shine(light.lampGlow * 18)
      const bulbScale = 0.9 + light.lampGlow * 0.45
      for (const bulb of lampBulbs) bulb.scale(bulbScale, bulbScale, bulbScale)
      turnHands(light.minutes)
      return light
    },
    stepFrame: mode => {
      const camLocal = scene.cameraEye()
      const [ox, , oz] = origin.origin()
      const worldEye: Vec3Tuple = [camLocal[0] + ox, camLocal[1], camLocal[2] + oz]
      const shift: FloatingOriginShift =
        mode === 'street' ? origin.recenter(worldEye) : { shifted: false, origin: [ox, 0, oz], delta: [0, 0, 0] }
      if (shift.shifted) applyOrigin(shift.origin[0], shift.origin[2])
      const rebasedEye: Vec3Tuple = shift.shifted ? [camLocal[0] - shift.delta[0], camLocal[1], camLocal[2] - shift.delta[2]] : camLocal
      if (lastLight) skyRig.update(lastLight, rebasedEye)
      syncChunksAndTargets(mode ?? 'birdseye', worldEye, shift.origin[0], shift.origin[2], shift.shifted)
      return shift
    },
    syncView: mode => {
      const camLocal = scene.cameraEye()
      const [ox, , oz] = origin.origin()
      syncChunksAndTargets(mode, [camLocal[0] + ox, camLocal[1], camLocal[2] + oz], ox, oz, false)
    },
    originOffset: () => origin.origin(),
    dispose: () => {
      lod.dispose()
      for (const entry of lamps) entry.lamp.remove()
      lamps.length = 0
      skyRig.setVisible(false)
    },
  }
}

function addFallbackItemShape(scene: WorldScene, item: WorldItemInstance, parent: Block | undefined, at: Vec3Tuple): void {
  const [sx, sy, sz] = item.size
  // Unrecoloured models (e.g. cacti) leave `colour` empty so Etch preserves authored colours; share one fallback colour.
  const colour = item.colour || DEFAULT_WARE_COLOUR
  if (item.shape === 'mug' || item.shape === 'bottle') {
    scene.add('post', { on: parent, at, size: [sx, sy, sz], colour, glow: item.shape === 'bottle' ? 0.3 : 0 })
  } else {
    scene.add('box', { on: parent, at, size: [sx, sy, sz], colour })
  }
}

function addItemShape(scene: WorldScene, item: WorldItemInstance, parent: Block | undefined, glbBudget: EtchGlbOptions): void {
  const local = canonicalToEnginePos(item.local_pos)
  const etchName = item.asset?.etch_name
  if (etchName) {
    const sy = item.size[1]
    scene.model(
      etchModelUrl(
        etchName,
        item.asset!.variant,
        'full',
        item.asset_hint.colour,
        item.asset_hint.material,
        item.asset!.part_colours,
        item.asset!.part_materials,
        glbBudget,
      ),
      {
        on: parent,
        at: [local[0], local[1] - sy * 0.5, local[2]],
        turn: canonicalYawToEngineDeg(item.asset_hint.yaw_deg),
        scale: item.asset_hint.model_scale,
        instead: on => addFallbackItemShape(scene, item, on, [0, sy * 0.5, 0]),
      },
    )
    return
  }
  addFallbackItemShape(scene, item, parent, local)
}

function addFallbackFixture(scene: WorldScene, f: WorldFixture, group: Block): void {
  if (f.kind === 'shelf') {
    for (const side of [-1, 1]) {
      scene.add('box', { on: group, at: [(side * f.width_m) / 2, 0, 0], size: [0.07, f.height_m, f.depth_m], colour: f.colour })
    }
    const planks = f.tiers.length > 0 ? f.tiers.map(tier => tier - f.y) : [-f.height_m * 0.22, f.height_m * 0.13, f.height_m * 0.5]
    for (const py of planks) {
      scene.add('box', { on: group, at: [0, py, 0], size: [f.width_m, 0.06, f.depth_m], colour: f.colour })
    }
    return
  }
  scene.add('box', { on: group, at: [0, 0, 0], size: [f.width_m, f.height_m, f.depth_m], colour: f.colour })
  scene.add('box', {
    on: group,
    at: [0, f.height_m * 0.5 + 0.02, 0],
    size: [f.width_m + 0.04, 0.05, f.depth_m + 0.04],
    colour: f.trim_colour,
  })
}

/** The upright box round something turned about the vertical: what a pick target is. */
function turnedSize(width: number, height: number, depth: number, yawDeg: number): Vec3Tuple {
  const rad = (yawDeg * Math.PI) / 180
  const [across, along] = [Math.abs(Math.cos(rad)), Math.abs(Math.sin(rad))]
  return [width * across + depth * along, height, width * along + depth * across]
}

function buildArticulatedCabinet(
  scene: WorldScene,
  f: WorldFixture,
  childItems: readonly WorldItemInstance[],
  initialOpenness: number,
  glbBudget: EtchGlbOptions,
): (openness01: number) => void {
  const root = scene.group()
  const basePos = canonicalToEnginePos([f.x, f.y, f.z])
  root.place(...basePos)
  root.turn(canonicalYawToEngineDeg(f.yaw_deg))

  const { width_m: w, height_m: h, depth_m: d } = f
  // Hollow outer carcass leaving the upper drawer bay visually clear.
  scene.add('box', { on: root, at: [0, -h * 0.14, 0], size: [w, h * 0.72, d], colour: f.colour })
  scene.add('box', { on: root, at: [0, h * 0.5, 0], size: [w + 0.06, 0.05, d + 0.06], colour: f.trim_colour })

  // 5-wall hollow sliding drawer group moved along its normalized joint axis.
  const drawer = scene.group(root)
  const dw = w * 0.88
  const dd = d * 0.88
  const dh = 0.16
  const dy = h * 0.24
  const wt = 0.03
  scene.add('box', { on: drawer, at: [0, dy - dh * 0.5, 0], size: [dw, wt, dd], colour: '#c7aa82' })
  scene.add('box', { on: drawer, at: [-dw * 0.5, dy, 0], size: [wt, dh, dd], colour: '#b8986c' })
  scene.add('box', { on: drawer, at: [dw * 0.5, dy, 0], size: [wt, dh, dd], colour: '#b8986c' })
  scene.add('box', { on: drawer, at: [0, dy, -dd * 0.5], size: [dw, dh, wt], colour: '#b8986c' })
  scene.add('box', { on: drawer, at: [0, dy, dd * 0.5], size: [dw, dh, wt], colour: f.colour })
  scene.add('box', { on: drawer, at: [0, dy, dd * 0.5 + 0.04], size: [0.18, 0.04, 0.04], colour: '#d5dbe0' })

  for (const item of childItems) addItemShape(scene, item, drawer, glbBudget)

  const joint = f.joint!
  const axis: Vec3Tuple = canonicalAxisToEngine(joint.axis)
  const applyOpenness = (openness01: number) => {
    const travel = joint.lower_limit + Math.max(0, Math.min(1, openness01)) * (joint.upper_limit - joint.lower_limit)
    drawer.place(axis[0] * travel, axis[1] * travel, axis[2] * travel)
  }
  applyOpenness(initialOpenness)

  scene.registerPickTarget({
    id: f.id,
    kind: 'fixture',
    center: basePos,
    size: turnedSize(w, h, d + joint.upper_limit, f.yaw_deg),
  })
  return applyOpenness
}

type SharedRoom = {
  /** Which of the town's own walls still stand, with the doors and windows in them. */
  readonly keeps: (at: { readonly z: number }, depth: number) => boolean
  /** Draws the rest as the game does, and says what moves in it. */
  readonly draw: (scene: WorldScene) => ((dt: number) => void) | void
}

const front = (at: { readonly z: number }, depth: number) => at.z > depth / 2 - 0.2
const depotPictures = warehousePictures()

/** The buildings whose inside is the room their game is played in, by the game. */
const SHARED: Readonly<Record<string, SharedRoom>> = {
  'potion-shop': {
    keeps: front,
    draw: scene => {
      const placing = { at: [0, 0, 0] } as const
      potionShell(scene, placing)
      // The room's floor stops short of the town's front door, and so do its stand-in boxes.
      scene.add('box', { at: [0, -0.07, 0], size: [7, 0.08, 6], colour: POTION_SHOP.floor })
      hangLanterns(scene, placing)
      bramble(scene, placed(placing, POTION_SHOP.bramble.at), 0)
    },
  },
  'cube-cakes': {
    keeps: front,
    draw: scene => {
      bakeryShell(scene, { at: [0, 0, 0] })
      batch(scene, [0, 0, -1.6])
    },
  },
  'freight-shift': {
    keeps: () => false,
    draw: scene => {
      // By day, the sun in through the windows.
      scene.setSky('#dcecff')
      scene.setSun({ at: SUN, intensity: 2.6, colour: '#ffe9c2', skyColour: '#b4c0d8', skyIntensity: 0.9, groundColour: '#5a5047' })
      // The town walks on level 0, and the game stands a dock above the floor.
      const on = scene.group()
      on.place(0, WAREHOUSE_DROP, 0)
      const hall = openWarehouse(scene, on, 3, 4, 4, depotPictures)
      stockWarehouse(scene, on, 3, 4)
      hall.raise()
      scene.lamp({ at: [5, 2.2, 0.8], colour: '#dfeaff', strength: 14, reach: 7 })
      return hall.drift
    },
  },
}

export function buildBuildingInterior(
  scene: WorldScene,
  payload: WorldInteriorPayload,
  openness: Readonly<Record<string, number>>,
  complexity = 3,
): InteriorSceneController {
  scene.clear()
  scene.clearPickTargets()
  const glbBudget = etchGlbBudget(complexity, 'full', lowSpec(), 'interior')
  scene.setSky('#1b1a1e')
  scene.setSun({
    at: [6, 14, 8],
    intensity: 2.2,
    colour: '#fff4df',
    skyColour: '#dce6f5',
    skyIntensity: 0.95,
    groundColour: '#5a5047',
  })
  const setters = new Map<string, (openness01: number) => void>()

  const shared = SHARED[payload.game_slug ?? '']
  const step = shared?.draw(scene) || undefined
  const stands = (at: { readonly z: number }) => !shared || shared.keeps(at, payload.depth_m)

  for (const room of shared ? [] : payload.rooms) {
    scene.add('box', {
      at: canonicalToEnginePos([room.x, -0.04, room.z]),
      size: [room.width_m, 0.08, room.depth_m],
      colour: room.floor_colour,
    })
  }

  for (const wall of payload.walls.filter(stands)) {
    scene.add('box', {
      at: canonicalToEnginePos([wall.x, wall.y, wall.z]),
      size: [wall.width_m, wall.height_m, wall.depth_m],
      colour: wall.colour,
    })
  }

  for (const op of payload.openings.filter(stands)) {
    if (op.kind === 'window') {
      const isX = op.width_m > op.depth_m
      scene.add('box', {
        at: canonicalToEnginePos([op.x, op.y, op.z]),
        size: [isX ? op.width_m : 0.04, op.height_m, isX ? 0.04 : op.depth_m],
        colour: '#b8dcf0',
        solid: 0.35,
        castShadows: false,
      })
    } else {
      scene.add('box', {
        at: canonicalToEnginePos([op.x, 0.015, op.z]),
        size: [op.width_m, 0.03, Math.max(op.depth_m, 0.22)],
        colour: '#70523a',
        castShadows: false,
      })
    }
  }

  // Visual exit mat + pick target on the front door (+Z).
  const doorPos = canonicalToEnginePos([payload.exit_door_pos[0], 0.02, payload.exit_door_pos[2] - 0.35])
  scene.add('box', { at: doorPos, size: [1.1, 0.04, 0.6], colour: '#755336' })
  scene.registerPickTarget({
    id: 'exit_door',
    kind: 'door',
    center: canonicalToEnginePos([payload.exit_door_pos[0], 1.1, payload.exit_door_pos[2]]),
    size: [1.2, 2.2, 0.4],
  })

  for (const f of payload.fixtures) {
    if (f.joint && f.drawer_instance_id) {
      const childItems = payload.items.filter(item => item.parent_instance_id === f.drawer_instance_id)
      const setter = buildArticulatedCabinet(scene, f, childItems, openness[f.id] ?? f.joint.default_openness, glbBudget)
      setters.set(f.id, setter)
      continue
    }
    const group = scene.group()
    const pos = canonicalToEnginePos([f.x, f.y, f.z])
    group.place(...pos)
    group.turn(canonicalYawToEngineDeg(f.yaw_deg))
    const etchName = f.asset?.etch_name
    if (etchName) {
      scene.model(
        etchModelUrl(
          etchName,
          f.asset!.variant,
          'full',
          f.asset_hint.colour,
          f.asset_hint.material,
          f.asset!.part_colours,
          f.asset!.part_materials,
          glbBudget,
        ),
        {
          on: group,
          at: [0, -f.height_m * 0.5, 0],
          turn: canonicalYawToEngineDeg(f.asset_hint.yaw_deg),
          scale: f.asset_hint.model_scale,
          instead: on => addFallbackFixture(scene, f, on),
        },
      )
    } else {
      addFallbackFixture(scene, f, group)
    }
    const onTopItems = payload.items.filter(item => item.parent_instance_id === f.instance_id)
    for (const item of onTopItems) addItemShape(scene, item, group, glbBudget)
    scene.registerPickTarget({ id: f.id, kind: 'fixture', center: pos, size: turnedSize(f.width_m, f.height_m, f.depth_m, f.yaw_deg) })
  }

  // Unparented items rest directly on the room floor.
  for (const item of payload.items.filter(one => one.parent_instance_id === null)) addItemShape(scene, item, undefined, glbBudget)

  return {
    step,
    setOpenness: (fixtureId, openness01) => {
      setters.get(fixtureId)?.(openness01)
    },
  }
}
