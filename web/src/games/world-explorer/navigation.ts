import type {
  WorldBuildingSummary,
  WorldDistrictSlice,
  WorldFurniture,
  WorldInteriorPayload,
  WorldItemInstance,
  WorldNetworkEdge,
  WorldNetworkNode,
} from '../../api'
import { canonicalToEnginePos, isPointInsideVolume, type Vec3Tuple } from '../../engine'

// Pure deterministic navigation, collision, A* pathfinding, and BDDL container evaluation for Market World.
// Zero DOM/WebGPU imports so every rule runs identically in Node unit tests and browser gameplay.

export type ExplorerMode = 'birdseye' | 'street' | 'interior'

export type WalkInput = {
  readonly forward: number
  readonly right: number
  readonly turn?: number
}

export type BirdsEyeState = {
  readonly focusX: number
  readonly focusZ: number
  readonly yawDeg: number
  readonly pitchDeg: number
  readonly distance: number
}

export type StreetState = {
  readonly x: number
  readonly z: number
  readonly yawDeg: number
  readonly pitchDeg: number
}

export type InteriorState = {
  readonly buildingId: string
  readonly x: number
  readonly z: number
  readonly yawDeg: number
  readonly pitchDeg: number
  readonly openness: Readonly<Record<string, number>>
}

export type CameraPose = {
  readonly from: Vec3Tuple
  readonly at: Vec3Tuple
  readonly fov: number
}

export type ContainerEvaluation = {
  readonly status: 'unknown' | 'empty' | 'populated'
  readonly openness: number
  readonly travelM: number
  readonly isOpen: boolean
  readonly itemsInside: readonly WorldItemInstance[]
  readonly bddlPredicates: readonly string[]
}

export const BIRDS_EYE_MIN_DIST = 8
export const BIRDS_EYE_MAX_DIST = 64
export const STREET_DROP_THRESHOLD = 10.5
const DEG = Math.PI / 180
const PLAYER_RADIUS = 0.45
const PLAYER_HEIGHT = 1.75
const WALK_SPEED = 4.2
const INTERIOR_SPEED = 2.6

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export function cameraPoseToEngine(pose: CameraPose): CameraPose {
  return {
    from: canonicalToEnginePos(pose.from),
    at: canonicalToEnginePos(pose.at),
    fov: pose.fov,
  }
}

export function initialBirdsEye(): BirdsEyeState {
  return { focusX: 0, focusZ: 2, yawDeg: -18, pitchDeg: 42, distance: 38 }
}

export function birdsEyeCameraPose(state: BirdsEyeState): CameraPose {
  const yaw = state.yawDeg * DEG
  const pitch = state.pitchDeg * DEG
  const horiz = state.distance * Math.cos(pitch)
  return {
    from: [state.focusX + Math.sin(yaw) * horiz, Math.max(2, state.distance * Math.sin(pitch)), state.focusZ + Math.cos(yaw) * horiz],
    at: [state.focusX, 0.8, state.focusZ],
    fov: 46,
  }
}

export function orbitBirdsEye(state: BirdsEyeState, dx: number, dy: number): BirdsEyeState {
  return {
    ...state,
    yawDeg: state.yawDeg - dx * 0.35,
    pitchDeg: clamp(state.pitchDeg + dy * 0.25, 16, 78),
  }
}

export function panBirdsEye(state: BirdsEyeState, dx: number, dz: number): BirdsEyeState {
  return {
    ...state,
    focusX: clamp(state.focusX + dx, -28, 28),
    focusZ: clamp(state.focusZ + dz, -28, 28),
  }
}

export function zoomBirdsEye(state: BirdsEyeState, deltaY: number): { state: BirdsEyeState; shouldEnterStreet: boolean } {
  const nextDist = clamp(state.distance + deltaY * 0.03, BIRDS_EYE_MIN_DIST, BIRDS_EYE_MAX_DIST)
  return {
    state: { ...state, distance: nextDist },
    shouldEnterStreet: nextDist <= STREET_DROP_THRESHOLD && deltaY < 0,
  }
}

export function focusOnBuilding(state: BirdsEyeState, building: WorldBuildingSummary): BirdsEyeState {
  return {
    ...state,
    focusX: building.x,
    focusZ: building.z,
    distance: Math.min(state.distance, 20),
    pitchDeg: clamp(state.pitchDeg, 26, 48),
  }
}

/** Rotate a building's local footprint `(width_m, depth_m)` by multiples of 90° (or general yaw AABB). */
export function buildingFootprintHalfExtents(building: WorldBuildingSummary): readonly [hx: number, hz: number] {
  const rad = building.yaw_deg * DEG
  const c = Math.abs(Math.cos(rad))
  const s = Math.abs(Math.sin(rad))
  return [(building.width_m * c + building.depth_m * s) * 0.5, (building.width_m * s + building.depth_m * c) * 0.5]
}

export function findNetworkPath(
  nodes: readonly WorldNetworkNode[],
  edges: readonly WorldNetworkEdge[],
  startId: string,
  goalId: string,
): string[] {
  const byId = new Map(nodes.map(n => [n.id, n]))
  if (!byId.has(startId) || !byId.has(goalId)) return []
  if (startId === goalId) return [startId]

  const adj = new Map<string, { to: string; w: number }[]>()
  for (const n of nodes) adj.set(n.id, [])
  for (const e of edges) {
    const a = byId.get(e.start)
    const b = byId.get(e.end)
    if (!a || !b) continue
    const w = Math.hypot(b.x - a.x, b.z - a.z)
    adj.get(e.start)!.push({ to: e.end, w })
    adj.get(e.end)!.push({ to: e.start, w })
  }

  const goal = byId.get(goalId)!
  const distToGoal = (id: string) => {
    const n = byId.get(id)!
    return Math.hypot(goal.x - n.x, goal.z - n.z)
  }

  const open = new Set<string>([startId])
  const cameFrom = new Map<string, string>()
  const gScore = new Map<string, number>([[startId, 0]])
  const fScore = new Map<string, number>([[startId, distToGoal(startId)]])

  while (open.size > 0) {
    let current = ''
    let bestF = Number.POSITIVE_INFINITY
    for (const id of open) {
      const f = fScore.get(id)!
      if (f < bestF) {
        bestF = f
        current = id
      }
    }
    if (current === goalId) {
      const path = [current]
      let prev = cameFrom.get(current)
      while (prev !== undefined) {
        path.push(prev)
        prev = cameFrom.get(prev)
      }
      path.reverse()
      return path
    }
    open.delete(current)
    for (const edge of adj.get(current)!) {
      const tentative = gScore.get(current)! + edge.w
      if (tentative < (gScore.get(edge.to) ?? Number.POSITIVE_INFINITY)) {
        cameFrom.set(edge.to, current)
        gScore.set(edge.to, tentative)
        fScore.set(edge.to, tentative + distToGoal(edge.to))
        open.add(edge.to)
      }
    }
  }
  return []
}

export function nearestNetworkNode(nodes: readonly WorldNetworkNode[], x: number, z: number): WorldNetworkNode | null {
  let best: WorldNetworkNode | null = null
  let bestDist = Number.POSITIVE_INFINITY
  for (const n of nodes) {
    const d = Math.hypot(n.x - x, n.z - z)
    if (d < bestDist) {
      bestDist = d
      best = n
    }
  }
  return best
}

export function streetStartState(slice: WorldDistrictSlice, nodeId?: string): StreetState {
  const chosen = slice.network_nodes.find(n => n.id === (nodeId ?? slice.start_node_id)) ?? slice.network_nodes[0]
  if (!chosen) return { x: 0, z: 6.5, yawDeg: 180, pitchDeg: 0 }
  return { x: chosen.x, z: chosen.z, yawDeg: 180, pitchDeg: 0 }
}

export function lookStreet(state: StreetState, dx: number, dy: number): StreetState {
  return {
    ...state,
    yawDeg: state.yawDeg - dx * 0.28,
    pitchDeg: clamp(state.pitchDeg - dy * 0.2, -32, 32),
  }
}

export function streetCameraPose(state: StreetState): CameraPose {
  const yaw = state.yawDeg * DEG
  const pitch = state.pitchDeg * DEG
  const lookDist = 6
  const fx = Math.sin(yaw) * Math.cos(pitch)
  const fy = Math.sin(pitch)
  const fz = Math.cos(yaw) * Math.cos(pitch)
  return {
    from: [state.x, 1.65, state.z],
    at: [state.x + fx * lookDist, 1.65 + fy * lookDist, state.z + fz * lookDist],
    fov: 58,
  }
}

function isStreetBlocked(x: number, z: number, slice: WorldDistrictSlice): boolean {
  const halfW = slice.width_m * 0.5 - 1.0
  const halfD = slice.depth_m * 0.5 - 1.0
  if (Math.abs(x) > halfW || Math.abs(z) > halfD) return true

  for (const b of slice.buildings) {
    const [hx, hz] = buildingFootprintHalfExtents(b)
    if (Math.abs(x - b.x) < hx + PLAYER_RADIUS && Math.abs(z - b.z) < hz + PLAYER_RADIUS) return true
  }

  let onBridge = false
  let onWater = false
  for (const p of slice.terrain) {
    const inside = Math.abs(x - p.x) <= p.width_m * 0.5 && Math.abs(z - p.z) <= p.depth_m * 0.5
    if (!inside) continue
    if (p.surface === 'bridge') onBridge = true
    if (!p.walkable) onWater = true
  }
  return onWater && !onBridge
}

function moveWithSubsteps(
  x: number,
  z: number,
  dx: number,
  dz: number,
  blocked: (nx: number, nz: number) => boolean,
): readonly [number, number] {
  const dist = Math.hypot(dx, dz)
  const steps = Math.max(1, Math.ceil(dist / 0.12))
  const sx = dx / steps
  const sz = dz / steps
  let cx = x
  let cz = z
  for (let i = 0; i < steps; i++) {
    if (!blocked(cx + sx, cz)) cx += sx
    if (!blocked(cx, cz + sz)) cz += sz
  }
  return [cx, cz]
}

export function stepStreetWalk(state: StreetState, input: WalkInput, dt: number, slice: WorldDistrictSlice): StreetState {
  const yawDeg = state.yawDeg - (input.turn ?? 0) * 95 * dt
  const yaw = yawDeg * DEG
  const fwdX = Math.sin(yaw)
  const fwdZ = Math.cos(yaw)
  const rightX = -Math.cos(yaw)
  const rightZ = Math.sin(yaw)
  const dx = (fwdX * input.forward + rightX * input.right) * WALK_SPEED * dt
  const dz = (fwdZ * input.forward + rightZ * input.right) * WALK_SPEED * dt
  const [x, z] = moveWithSubsteps(state.x, state.z, dx, dz, (nx, nz) => isStreetBlocked(nx, nz, slice))
  return { ...state, x, z, yawDeg }
}

export function nearbyEnterableDoor(
  state: StreetState,
  buildings: readonly WorldBuildingSummary[],
  maxDist = 4.5,
): WorldBuildingSummary | null {
  let best: WorldBuildingSummary | null = null
  let bestDist = maxDist
  for (const b of buildings) {
    if (!b.enterable) continue
    const d = Math.hypot(state.x - b.door.x, state.z - b.door.z)
    if (d <= bestDist) {
      bestDist = d
      best = b
    }
  }
  return best
}

export function enterBuildingState(payload: WorldInteriorPayload): InteriorState {
  const openness: Record<string, number> = {}
  for (const f of payload.furniture) {
    if (f.joint) openness[f.id] = f.joint.default_openness
  }
  return {
    buildingId: payload.building_id,
    x: payload.spawn_pos[0],
    z: payload.spawn_pos[2],
    yawDeg: payload.spawn_yaw_deg === 0 ? 180 : payload.spawn_yaw_deg,
    pitchDeg: -6,
    openness,
  }
}

export function interiorCameraPose(state: InteriorState): CameraPose {
  const yaw = state.yawDeg * DEG
  const pitch = state.pitchDeg * DEG
  const fx = Math.sin(yaw) * Math.cos(pitch)
  const fy = Math.sin(pitch)
  const fz = Math.cos(yaw) * Math.cos(pitch)
  return {
    from: [state.x, 1.55, state.z],
    at: [state.x + fx * 4, 1.55 + fy * 4, state.z + fz * 4],
    fov: 60,
  }
}

export function currentRoomOf(state: InteriorState, payload: WorldInteriorPayload) {
  return (
    payload.rooms.find(r => Math.abs(state.x - r.x) <= r.width_m * 0.5 && Math.abs(state.z - r.z) <= r.depth_m * 0.5) ?? payload.rooms[0]!
  )
}

function isInteriorBlocked(x: number, z: number, payload: WorldInteriorPayload): boolean {
  const halfW = payload.width_m * 0.5 - 0.35
  const halfD = payload.depth_m * 0.5 - 0.35
  if (Math.abs(x) > halfW || Math.abs(z) > halfD) return true
  for (const w of payload.walls) {
    // Skip overhead doorway lintels so players can walk cleanly between rooms.
    if (w.y - w.height_m * 0.5 >= PLAYER_HEIGHT) continue
    if (Math.abs(x - w.x) < w.width_m * 0.5 + 0.25 && Math.abs(z - w.z) < w.depth_m * 0.5 + 0.25) return true
  }
  return false
}

export function stepInteriorWalk(state: InteriorState, input: WalkInput, dt: number, payload: WorldInteriorPayload): InteriorState {
  const yawDeg = state.yawDeg - (input.turn ?? 0) * 95 * dt
  const yaw = yawDeg * DEG
  const fwdX = Math.sin(yaw)
  const fwdZ = Math.cos(yaw)
  const rightX = -Math.cos(yaw)
  const rightZ = Math.sin(yaw)
  const dx = (fwdX * input.forward + rightX * input.right) * INTERIOR_SPEED * dt
  const dz = (fwdZ * input.forward + rightZ * input.right) * INTERIOR_SPEED * dt
  const [x, z] = moveWithSubsteps(state.x, state.z, dx, dz, (nx, nz) => isInteriorBlocked(nx, nz, payload))
  return { ...state, x, z, yawDeg }
}

export function setFurnitureOpenness(state: InteriorState, furnitureId: string, openness01: number): InteriorState {
  return {
    ...state,
    openness: { ...state.openness, [furnitureId]: clamp(openness01, 0, 1) },
  }
}

export function formatMinutes(rawMinutes: number): string {
  const wrapped = ((Math.round(rawMinutes) % 1440) + 1440) % 1440
  const hh = String(Math.floor(wrapped / 60)).padStart(2, '0')
  const mm = String(wrapped % 60).padStart(2, '0')
  return `${hh}:${mm}`
}

/** Evaluates a furniture container's live openness, physical travel, contained instances, and BDDL predicates. */
export function evaluateContainerState(payload: WorldInteriorPayload, furniture: WorldFurniture, openness01: number): ContainerEvaluation {
  const openness = clamp(openness01, 0, 1)
  const joint = furniture.joint!
  const travelM = joint.lower_limit + openness * (joint.upper_limit - joint.lower_limit)
  const isOpen = openness >= 0.25
  if (!payload.contents_known || !furniture.contents_known) {
    return { status: 'unknown', openness, travelM, isOpen, itemsInside: [], bddlPredicates: [] }
  }
  const parentId = furniture.drawer_instance_id!
  const volume = furniture.usable_volume!
  const itemsInside = payload.items.filter(item => item.parent_instance_id === parentId && isPointInsideVolume(item.local_pos, volume))
  const bddlPredicates = [
    ...(isOpen ? [`(open ${parentId})`] : [`(not (open ${parentId}))`]),
    ...itemsInside.map(item => `(inside ${item.instance_id} ${parentId})`),
  ]
  return {
    status: itemsInside.length > 0 ? 'populated' : 'empty',
    openness,
    travelM,
    isOpen,
    itemsInside,
    bddlPredicates,
  }
}
