import type { WorldBuildingSummary, WorldDistrictSlice, WorldFurniture, WorldInteriorPayload, WorldItemInstance } from '../../api'
import {
  type Block,
  canonicalAxisToEngine,
  canonicalToEnginePos,
  canonicalYawToEngineDeg,
  type Vec3Tuple,
  type WorldScene,
} from '../../engine'

// Builds Market World exteriors and lazy-loaded building interiors on top of `WorldScene`.
// All canonical RH Y-up coordinates pass through `frames.ts` so `ignifx`'s LH Y-up mirror never drifts.

export type ExteriorSceneController = {
  readonly setLampGlow: (glow: number) => void
}

export type InteriorSceneController = {
  readonly setOpenness: (furnitureId: string, openness01: number) => void
}

const TERRAIN_COLOUR: Record<string, string> = {
  grass: '#6b9454',
  cobble: '#a49d91',
  road: '#545861',
  water: '#4c86b3',
  bridge: '#c9bfb0',
  park: '#5c8c4a',
}

function addBuildingStandIn(scene: WorldScene, b: WorldBuildingSummary, parent: Block): void {
  const { width_m: w, height_m: h, depth_m: d } = b
  scene.add('box', { on: parent, at: [0, h * 0.5, 0], size: [w, h, d], colour: b.wall_colour })
  // Front door on canonical +Z (unchanged sign in LH Y-up).
  scene.add('box', { on: parent, at: [0, 1.05, d * 0.5 + 0.04], size: [1.15, 2.1, 0.1], colour: b.trim_colour })
  // Two simple front windows flanking or above the door.
  scene.add('box', { on: parent, at: [-w * 0.28, h * 0.62, d * 0.5 + 0.04], size: [0.95, 1.05, 0.08], colour: '#f2dba0', glow: 0.25 })
  scene.add('box', { on: parent, at: [w * 0.28, h * 0.62, d * 0.5 + 0.04], size: [0.95, 1.05, 0.08], colour: '#f2dba0', glow: 0.25 })

  if (b.roof_style === 'spire') {
    scene.add('cone', { on: parent, at: [0, h + 2.4, 0], size: [w * 1.05, 4.8, d * 1.05], colour: b.roof_colour })
    scene.add('ball', { on: parent, at: [0, h * 0.78, d * 0.5 + 0.08], size: [1.5, 1.5, 0.15], colour: '#f6f2e8', glow: 0.45 })
  } else if (b.roof_style === 'flat') {
    scene.add('box', { on: parent, at: [0, h + 0.25, 0], size: [w + 0.3, 0.5, d + 0.3], colour: b.roof_colour })
  } else {
    scene.add('cone', { on: parent, at: [0, h + 1.4, 0], size: [w * 1.12, 2.8, d * 1.12], colour: b.roof_colour })
  }
}

export function buildTownExterior(scene: WorldScene, slice: WorldDistrictSlice): ExteriorSceneController {
  scene.clear()
  scene.clearPickTargets()
  const lampBulbs: Block[] = []

  for (const patch of slice.terrain) {
    const pos = canonicalToEnginePos([patch.x, patch.y - 0.05, patch.z])
    scene.add('box', {
      at: pos,
      size: [patch.width_m, 0.1, patch.depth_m],
      colour: TERRAIN_COLOUR[patch.surface]!,
    })
  }

  for (const b of slice.buildings) {
    const root = scene.group()
    root.place(...canonicalToEnginePos([b.x, 0, b.z]))
    root.turn(canonicalYawToEngineDeg(b.yaw_deg))
    addBuildingStandIn(scene, b, root)

    const rad = (b.yaw_deg * Math.PI) / 180
    const hw = b.width_m * Math.abs(Math.cos(rad)) + b.depth_m * Math.abs(Math.sin(rad))
    const hd = b.width_m * Math.abs(Math.sin(rad)) + b.depth_m * Math.abs(Math.cos(rad))
    scene.registerPickTarget({
      id: b.id,
      kind: 'building',
      center: canonicalToEnginePos([b.x, b.height_m * 0.5, b.z]),
      size: [hw, b.height_m + 1.5, hd],
    })
  }

  for (const prop of slice.props) {
    const base = canonicalToEnginePos([prop.x, 0, prop.z])
    if (prop.prop_type === 'lamp') {
      scene.add('post', { at: [base[0], 1.6, base[2]], size: [0.16, 3.2, 0.16], colour: '#2d3138' })
      const bulb = scene.add('ball', { at: [base[0], 3.3, base[2]], size: [0.45, 0.45, 0.45], colour: '#ffd480', glow: 0.2 })
      lampBulbs.push(bulb)
    } else if (prop.prop_type === 'tree') {
      const s = prop.scale
      scene.add('post', { at: [base[0], 1.0 * s, base[2]], size: [0.45 * s, 2.0 * s, 0.45 * s], colour: '#6b492b' })
      scene.add('ball', { at: [base[0], 2.8 * s, base[2]], size: [2.6 * s, 2.8 * s, 2.6 * s], colour: '#467a3e' })
    } else if (prop.prop_type === 'bench') {
      const root = scene.group()
      root.place(...base)
      root.turn(canonicalYawToEngineDeg(prop.yaw_deg))
      scene.add('box', { on: root, at: [0, 0.42, 0], size: [1.5, 0.12, 0.45], colour: '#7f5434' })
      scene.add('box', { on: root, at: [0, 0.72, -0.2], size: [1.5, 0.36, 0.08], colour: '#7f5434' })
    } else if (prop.prop_type === 'fountain') {
      scene.add('post', { at: [base[0], 0.35, base[2]], size: [2.6, 0.7, 2.6], colour: '#b8b2a7' })
      scene.add('post', { at: [base[0], 0.48, base[2]], size: [2.1, 0.5, 2.1], colour: '#5aa2cc' })
      scene.add('post', { at: [base[0], 1.0, base[2]], size: [0.45, 1.4, 0.45], colour: '#c5bfb3' })
    } else {
      // postbox / bollard
      scene.add('post', { at: [base[0], 0.75, base[2]], size: [0.48, 1.5, 0.48], colour: '#bc2828' })
    }
  }

  return {
    setLampGlow: glow => {
      const scale = 0.9 + glow * 0.45
      for (const bulb of lampBulbs) bulb.scale(scale, scale, scale)
    },
  }
}

function addItemShape(scene: WorldScene, item: WorldItemInstance, parent: Block): void {
  const local = canonicalToEnginePos(item.local_pos)
  const [sx, sy, sz] = item.size
  if (item.shape === 'fork') {
    scene.add('box', { on: parent, at: local, size: [sx, sy, sz], colour: item.colour })
  } else if (item.shape === 'mug' || item.shape === 'bottle') {
    scene.add('post', { on: parent, at: local, size: [sx, sy, sz], colour: item.colour, glow: item.shape === 'bottle' ? 0.3 : 0 })
  } else {
    scene.add('box', { on: parent, at: local, size: [sx, sy, sz], colour: item.colour })
  }
}

function buildArticulatedCabinet(
  scene: WorldScene,
  f: WorldFurniture,
  childItems: readonly WorldItemInstance[],
  initialOpenness: number,
): (openness01: number) => void {
  const root = scene.group()
  const basePos = canonicalToEnginePos([f.x, f.y, f.z])
  root.place(...basePos)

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

  for (const item of childItems) addItemShape(scene, item, drawer)

  const joint = f.joint!
  const axis: Vec3Tuple = canonicalAxisToEngine(joint.axis)
  const applyOpenness = (openness01: number) => {
    const travel = joint.lower_limit + Math.max(0, Math.min(1, openness01)) * (joint.upper_limit - joint.lower_limit)
    drawer.place(axis[0] * travel, axis[1] * travel, axis[2] * travel)
  }
  applyOpenness(initialOpenness)

  scene.registerPickTarget({
    id: f.id,
    kind: 'furniture',
    center: basePos,
    size: [w, h, d + joint.upper_limit],
  })
  return applyOpenness
}

export function buildBuildingInterior(
  scene: WorldScene,
  payload: WorldInteriorPayload,
  openness: Readonly<Record<string, number>>,
): InteriorSceneController {
  scene.clear()
  scene.clearPickTargets()
  const setters = new Map<string, (openness01: number) => void>()

  for (const room of payload.rooms) {
    scene.add('box', {
      at: canonicalToEnginePos([room.x, -0.04, room.z]),
      size: [room.width_m, 0.08, room.depth_m],
      colour: room.floor_colour,
    })
  }

  for (const wall of payload.walls) {
    scene.add('box', {
      at: canonicalToEnginePos([wall.x, wall.y, wall.z]),
      size: [wall.width_m, wall.height_m, wall.depth_m],
      colour: wall.colour,
    })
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

  for (const f of payload.furniture) {
    if (f.joint && f.drawer_instance_id) {
      const childItems = payload.items.filter(item => item.parent_instance_id === f.drawer_instance_id)
      const setter = buildArticulatedCabinet(scene, f, childItems, openness[f.id] ?? f.joint.default_openness)
      setters.set(f.id, setter)
      continue
    }
    const group = scene.group()
    const pos = canonicalToEnginePos([f.x, f.y, f.z])
    group.place(...pos)
    scene.add('box', { on: group, at: [0, 0, 0], size: [f.width_m, f.height_m, f.depth_m], colour: f.colour })
    scene.add('box', {
      on: group,
      at: [0, f.height_m * 0.5 + 0.02, 0],
      size: [f.width_m + 0.04, 0.05, f.depth_m + 0.04],
      colour: f.trim_colour,
    })
    const onTopItems = payload.items.filter(item => item.parent_instance_id === f.instance_id)
    for (const item of onTopItems) addItemShape(scene, item, group)
    scene.registerPickTarget({ id: f.id, kind: 'furniture', center: pos, size: [f.width_m, f.height_m, f.depth_m] })
  }

  return {
    setOpenness: (furnitureId, openness01) => {
      setters.get(furnitureId)?.(openness01)
    },
  }
}
