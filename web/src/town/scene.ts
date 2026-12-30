// Shared miniature 3D town renderer built on `web/src/engine` (no direct `@ignifx/*` imports).
// Loads Etch models when approved and always supplies charming plain-shape fallbacks so games run offline.

import { etchModelUrl } from '../api'
import {
  type Block,
  createLodController,
  type DetailLevel,
  type FinishLight,
  type Lamp,
  lowSpec,
  type ModelBlock,
  type Room,
  type View,
} from '../engine'
import { altAzToUnit, SKY_PRESETS, type SkyLocation, smoothstep } from './astronomy'
import { createBakeryStage, queueUrls } from './bakery'
import { bandstandUrls, createBandstandStage } from './bandstand'
import { dayAt, type DayLight } from './day'
import { findPath, type PlacedBuilding, type TownDocument, type TownFixture, type Vec3 } from './layout'
import { createMarketStage, marketUrls } from './market'
import { createPotionShopStage, potionQueueUrls } from './potion-shop'
import { createSkyRig } from './sky'
import { createSquareStage, squareUrls } from './square'
import type { PlaceStage, StageMode, TownLamp } from './stage'
import { createStationStage, stationUrls } from './station'

export type Mood = 'idle' | 'walk' | 'pleased' | 'startled' | 'yawn' | 'grumpy'
export type CameraPreset =
  | 'overview'
  | 'bakery'
  | 'potion_shop'
  | 'square'
  | 'market_stall'
  | 'bandstand'
  | 'station'
  | 'east'
  | 'west'
  | 'sky'

export type TownBeat = {
  readonly minutes: number
  readonly focus: string
  readonly walker?: { readonly fromNode: string; readonly toNode: string; readonly progress: number; readonly mood: Mood }
  readonly badge?: { readonly placeId: string; readonly colour: string }
  readonly stage?: { readonly placeId: string; readonly mode: StageMode; readonly progress: number }
}

export type TownStage = {
  readonly applyDay: (minutes: number) => DayLight
  readonly setLocation: (location: SkyLocation) => DayLight
  readonly focusPlace: (placeId: string, seconds?: number) => void
  readonly setView: (preset: CameraPreset, seconds?: number) => void
  readonly orbit: (dYawDeg: number, dPitchDeg: number) => void
  readonly step: (dt: number) => void
  readonly poseBeat: (beat: TownBeat, snap?: boolean) => void
  readonly reset: () => void
}

export const OVERVIEW: View = { from: [0, 12.5, -42], at: [0, 7.5, 4], fov: 46 }

export const CAMERA_PRESETS: Readonly<
  Record<Exclude<CameraPreset, 'bakery' | 'potion_shop' | 'square' | 'market_stall' | 'bandstand' | 'station'>, View>
> = {
  overview: OVERVIEW,
  east: { from: [6, 5.5, -16], at: [-50, 18, -10], fov: 54 }, // Sunrise horizon (East = -X)
  west: { from: [-6, 5.5, -16], at: [50, 18, -10], fov: 54 }, // Sunset horizon (West = +X)
  sky: { from: [0, 3.0, -24], at: [0, 36, 40], fov: 62 }, // High South sky (Sun, Moon, stars)
}

const SURFACE_COLOURS: Readonly<Record<string, string>> = {
  grass: '#6b944f',
  cobble: '#9e978b',
  road: '#4e5259',
  water: '#4c80a8',
  bridge: '#c9bfae',
  park: '#5c8c48',
  pitch: '#4d8a3f',
  plaza: '#b8b1a3',
  sand: '#d8c599',
  cliff: '#7c7770',
}

const drawClockFace = (pen: CanvasRenderingContext2D) => {
  pen.clearRect(0, 0, 256, 256)
  pen.fillStyle = '#f8f3e6'
  pen.beginPath()
  pen.arc(128, 128, 118, 0, Math.PI * 2)
  pen.fill()
  pen.strokeStyle = '#3b3228'
  pen.lineWidth = 10
  pen.stroke()
  pen.fillStyle = '#2b241d'
  pen.font = 'bold 24px sans-serif'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  for (let h = 1; h <= 12; h += 1) {
    const a = (h / 12) * Math.PI * 2 - Math.PI / 2
    pen.fillText(String(h), 128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86)
  }
}

const buildFallbackBuilding = (room: Room, b: PlacedBuilding, on: Block) => {
  const [w, h, d] = b.size_m
  if (b.building_type === 'market_stall') {
    room.add('box', { colour: b.wallColour, at: [0, 0.42, 0], size: [w, 0.84, d * 0.78], on })
    room.add('box', { colour: '#f2e8d4', at: [0, 0.86, 0], size: [w * 1.04, 0.08, d * 0.84], on })
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        room.add('post', { colour: '#5e3c24', at: [sx * (w * 0.46), 1.45, sz * (d * 0.36)], size: [0.14, 1.3, 0.14], on })
      }
    }
    room.add('box', { colour: b.roofColour, at: [0, 2.15, 0], size: [w * 1.08, 0.24, d * 1.02], on })
    return
  }
  if (b.building_type === 'bandstand') {
    room.add('box', { colour: b.wallColour, at: [0, 0.28, 0], size: [w, 0.56, d], on })
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        room.add('post', { colour: '#5e3c24', at: [sx * (w * 0.4), 1.48, sz * (d * 0.4)], size: [0.16, 1.84, 0.16], on })
      }
    }
    room.add('cone', { colour: b.roofColour, at: [0, 2.9, 0], size: [Math.max(w, d) * 1.06, 1.1, Math.max(w, d) * 1.06], on })
    return
  }
  const bodyH = b.building_type === 'clock_tower' ? h * 0.8 : h * 0.68
  const roofH = h - bodyH
  room.add('box', { colour: b.wallColour, at: [0, bodyH * 0.5, 0], size: [w, bodyH, d], on })
  room.add('cone', {
    colour: b.roofColour,
    at: [0, bodyH + roofH * 0.5, 0],
    size: [Math.max(w, d) * 0.88, roofH, Math.max(w, d) * 0.88],
    on,
  })
  room.add('box', {
    colour: '#5e3c24',
    at: [0, Math.min(1.1, bodyH * 0.4), d * 0.5 + 0.04],
    size: [0.9, Math.min(2.1, bodyH * 0.72), 0.14],
    on,
  })
}

/** How far round from twelve the hands are, in degrees. */
const minuteHandAt = (minutes: number) => (minutes % 60) * 6
const hourHandAt = (minutes: number) => ((minutes % 720) / 720) * 360

/** A clock on the front of the plain clock tower. Gives back what sets its hands. */
const buildFallbackClock = (room: Room, tower: PlacedBuilding, on: Block) => {
  const face = room.group(on)
  face.place(0, tower.size_m[1] * 0.66, -tower.size_m[2] * 0.5 - 0.22)
  room.board([2.9, 2.9], [256, 256], drawClockFace, face)
  const hour = room.group(face)
  hour.place(0, 0, -0.06)
  room.add('box', { colour: '#2b241d', at: [0, 0.42, 0], size: [0.16, 0.85, 0.08], on: hour })
  const minute = room.group(face)
  minute.place(0, 0, -0.1)
  room.add('box', { colour: '#9e2b25', at: [0, 0.58, 0], size: [0.11, 1.18, 0.08], on: minute })
  return (minutes: number) => {
    minute.turn(0, 0, minuteHandAt(minutes))
    hour.turn(0, 0, hourHandAt(minutes))
  }
}

const buildWalkerFallback = (room: Room, on: Block) => {
  room.add('post', { colour: '#d47c4e', at: [0, 0.75, 0], size: [0.7, 1.3, 0.7], on })
  room.add('ball', { colour: '#f2c79d', at: [0, 1.65, 0], size: [0.68, 0.68, 0.68], on })
  room.add('cone', { colour: '#2f6a9e', at: [0, 2.2, 0], size: [0.75, 0.55, 0.75], on })
}

function interpolatePath(town: TownDocument, fromNode: string, toNode: string, progress: number): Vec3 {
  const ids = findPath(town.network, fromNode, toNode)
  const nodes = ids.map(id => town.network.nodes.find(n => n.id === id)!).filter(Boolean)
  if (nodes.length === 0) return [0, 0, 4.5]
  if (nodes.length === 1) return [nodes[0]!.x, nodes[0]!.y, nodes[0]!.z]
  const clamped = Math.max(0, Math.min(1, progress))
  const scaled = clamped * (nodes.length - 1)
  const idx = Math.min(nodes.length - 2, Math.floor(scaled))
  const frac = scaled - idx
  const a = nodes[idx]!
  const b = nodes[idx + 1]!
  return [a.x + (b.x - a.x) * frac, a.y + (b.y - a.y) * frac, a.z + (b.z - a.z) * frac]
}

/** The models are made at full size, about twice as wide as their plots, so each is brought down to stand on its own with
 * the path to its door clear. The clock tower is left as tall as it is, so its clock can be read from across the town. */
const BUILDING_SCALE: Readonly<Record<string, number>> = {
  school: 0.6,
  post_office: 0.6,
  library: 0.6,
  cottage: 0.6,
  bandstand: 0.6,
  market_stall: 0.8,
  boathouse: 0.5,
  theatre: 0.47,
  station: 0.45,
}

/** The clock tower model's four clocks, the axis their hands turn about, and which way round is clockwise from in front. */
const TOWER_CLOCKS = [
  ['clock_nz', 'z', 1],
  ['clock_pz', 'z', -1],
  ['clock_nx', 'x', 1],
  ['clock_px', 'x', -1],
] as const
const HOUR_HAND_MADE_AT = 300 // the hour hand was made pointing at ten o'clock, and the minute hand at twelve

/** Whether a building would stand in front of the camera, or round it. The models are a little wider than their plots. */
function inTheWay({ x, z, size_m: [w, , d] }: PlacedBuilding, from: Vec3, to: Vec3): boolean {
  const reach = Math.max(w, d) * 0.8
  return [0, 0.25, 0.5, 0.75, 1].some(
    t => Math.abs(from[0] + (to[0] - from[0]) * t - x) < reach && Math.abs(from[2] + (to[2] - from[2]) * t - z) < reach,
  )
}

const WALKER = () => etchModelUrl('fox', 'shopper')

/** Plain Etch fixtures in Turn the Day that support distance-based LOD copies (`full`..`speck`). */
const LOD_PROPS = new Set(['duck', 'oak', 'owl', 'ferry'])
const LOD_LEVELS: readonly DetailLevel[] = ['full', 'medium', 'low', 'tiny', 'speck']

/** Every model the town asks Etch for, beside the bakery's and potion shop's own. */
export const townUrls = (town: TownDocument) => [
  ...town.buildings
    .filter(b => b.building_type !== 'bakery' && b.building_type !== 'potion_shop')
    .map(b => etchModelUrl(b.asset.etch_name, b.asset.variant)),
  ...town.fixtures.flatMap(({ etch_name }) =>
    LOD_PROPS.has(etch_name) ? LOD_LEVELS.map(level => etchModelUrl(etch_name, '', level)) : [etchModelUrl(etch_name)],
  ),
  ...queueUrls(),
  ...potionQueueUrls(),
  ...squareUrls(),
  ...marketUrls(),
  ...bandstandUrls(),
  ...stationUrls(),
  WALKER(),
]

/** Open a miniature 3D town inside `room`, with the buildings there are by a level, or all of them. Pure `applyDay` / `poseBeat` calls make rewinding exact. */
/** What the picture's finish is told of the light: towards the sun by day (the moon by night), how golden the hour, how dark. */
export function finishLightOf(light: DayLight): FinishLight {
  const sunAlt = light.sky.sun.altitudeDeg
  const moonAlt = light.sky.moon.altitudeDeg
  const night = 1 - smoothstep(-10, 1, sunAlt)
  // Golden around sunrise and sunset, fading as the sun climbs and as twilight deepens.
  const warmth = smoothstep(-7, 1, sunAlt) * (1 - smoothstep(6, 28, sunAlt))
  let towards: FinishLight['towards'] = null
  if (sunAlt > -1.8) towards = light.sky.sun.direction
  else if (moonAlt > 2 && light.sky.moon.illuminatedFraction > 0.2) towards = altAzToUnit(moonAlt, light.sky.moon.azimuthDeg)
  return { towards, warmth, night }
}

export function openTown(room: Room, town: TownDocument, unlockedLevel = Infinity): TownStage {
  // Wide unshadowed countryside ground skirt so terrain meets the sky dome cleanly at the horizon.
  room.add('box', {
    colour: '#4d6a3c',
    at: [0, -0.25, 0],
    size: [260, 0.1, 260],
    castShadows: false,
    receiveShadows: false,
  })

  for (const patch of town.patches) {
    room.add('box', {
      colour: SURFACE_COLOURS[patch.surface]!,
      at: [patch.x, patch.y - 0.1, patch.z],
      size: [patch.width_m, 0.2, patch.depth_m],
    })
  }

  const lod = createLodController(room)
  const finest: DetailLevel = lowSpec() ? 'medium' : 'full'
  let currentMinutes = 480
  let turnHands = (_minutes: number) => {}
  const standing: { b: PlacedBuilding; model: Block }[] = []
  for (const b of town.buildings) {
    if (b.unlock_level > unlockedLevel) continue
    if (b.building_type === 'bakery' || b.building_type === 'potion_shop') continue // shared open-fronted interiors stand there
    const isTower = b.building_type === 'clock_tower'
    const model = room.model(etchModelUrl(b.asset.etch_name, b.asset.variant), {
      at: [b.x, b.y, b.z],
      turn: b.yaw_deg,
      scale: BUILDING_SCALE[b.building_type] ?? 1,
      onLoad: () => turnHands(currentMinutes),
      instead: on => {
        buildFallbackBuilding(room, b, on)
        if (!isTower) return
        turnHands = buildFallbackClock(room, b, on)
        turnHands(currentMinutes)
      },
    })
    standing.push({ b, model })
    if (!isTower) continue
    turnHands = minutes => {
      for (const [clock, axis, way] of TOWER_CLOCKS) {
        model.turnPart(`${clock}.minute_hand`, axis, way * minuteHandAt(minutes))
        model.turnPart(`${clock}.hour_hand`, axis, way * (hourHandAt(minutes) - HOUR_HAND_MADE_AT))
      }
    }
  }

  let trainModel!: ModelBlock
  let trainFixture!: TownFixture
  for (const fixture of town.fixtures) {
    const { etch_name, at, turn, scale, plain } = fixture
    const instead = (on: Block) => room.add(plain.shape, { colour: plain.colour, at: [0, plain.size[1] / 2, 0], size: plain.size, on })
    if (LOD_PROPS.has(etch_name)) {
      lod.add({
        at,
        turn,
        scale,
        supportsLod: true,
        finest,
        urlFor: level => etchModelUrl(etch_name, '', level),
        instead,
      })
    } else {
      const model = room.model(etchModelUrl(etch_name), { at, turn, scale, instead })
      if (etch_name === 'steam train') {
        trainModel = model
        trainFixture = fixture
      }
    }
  }
  // The owl sits on a post by its tree.
  room.add('post', { colour: '#6b4d33', at: [-25, 0.9, 8.2], size: [0.4, 1.8, 0.4] })

  // Street lamps that turn on smoothly at dusk and stay lit overnight.
  const lamps: (TownLamp & { pos: Vec3; post: Block; light: Lamp; bulb: Block })[] = town.lamps.map(([lx, ly, lz]) => {
    const post = room.add('post', { colour: '#2c3038', at: [lx, ly + 1.6, lz], size: [0.16, 3.2, 0.16] })
    const bulb = room.add('ball', { colour: '#ffdf8e', at: [lx, ly + 3.35, lz], size: [0.46, 0.46, 0.46], glow: 0.4 })
    const light = room.lamp({ at: [lx, ly + 3.3, lz], colour: '#ffcf7a', strength: 0, reach: 14 })
    return {
      pos: [lx, ly, lz],
      bulbPos: [lx, ly + 3.35, lz],
      post,
      light,
      bulb,
      setGlow: glow => {
        light.shine(glow * 18)
        const s = 0.85 + glow * 0.35
        bulb.scale(s, s, s)
      },
    }
  })

  const lampInTheWay = ([lx, , lz]: Vec3, from: Vec3, to: Vec3): boolean =>
    [0, 0.2, 0.4, 0.6, 0.8, 1].some(t => Math.hypot(from[0] + (to[0] - from[0]) * t - lx, from[2] + (to[2] - from[2]) * t - lz) < 1.9)

  /** Takes away buildings and street lamps in front of a place while the camera is there, and puts them back. */
  const clearFor = (place?: TownDocument['places'][string]) => {
    for (const { b, model } of standing)
      model.visible(!place || b.id === place.target_id || !inTheWay(b, place.camera_spot, place.camera_look_at))
    for (const lamp of lamps) {
      const shown = !place || !lampInTheWay(lamp.pos, place.camera_spot, place.camera_look_at)
      lamp.post.visible(shown)
      lamp.bulb.visible(shown)
    }
  }

  const skyRig = createSkyRig(room)
  const bakeryBuilding = town.buildings.find(b => b.building_type === 'bakery')!
  const potionBuilding = town.buildings.find(b => b.building_type === 'potion_shop')!
  const clockTowerBuilding = town.buildings.find(b => b.building_type === 'clock_tower')!
  const marketBuilding = town.buildings.find(b => b.building_type === 'market_stall')!
  const bandstandBuilding = town.buildings.find(b => b.building_type === 'bandstand')!
  const stationBuilding = town.buildings.find(b => b.building_type === 'station')!
  const placeStages = new Map<string, PlaceStage>([
    ['bakery', createBakeryStage(room, bakeryBuilding)],
    ['potion_shop', createPotionShopStage(room, potionBuilding)],
    ['square', createSquareStage(room, clockTowerBuilding, lamps)],
    ...(marketBuilding.unlock_level <= unlockedLevel ? ([['market_stall', createMarketStage(room, marketBuilding)]] as const) : []),
    ...(bandstandBuilding.unlock_level <= unlockedLevel ? ([['bandstand', createBandstandStage(room, bandstandBuilding)]] as const) : []),
    ...(stationBuilding.unlock_level <= unlockedLevel
      ? ([['station', createStationStage(room, stationBuilding, trainModel, trainFixture)]] as const)
      : []),
  ])

  // The tower's clock is lit at night as well, so that the time can still be read.
  const clockLights = [-1, 1].map(side => room.lamp({ at: [0, 12.8, side * 5.5], colour: '#ffe2b0', strength: 0, reach: 9 }))

  // Townsperson walking between places along A* footpaths.
  const walker = room.model(WALKER(), {
    at: [0, 0, 4.5],
    unique: true,
    instead: on => buildWalkerFallback(room, on),
  })

  // Outcome beacons keyed by colour so each outcome renders its own supplied badge colour.
  const beacons = new Map<string, Block>()
  const hideBeacons = () => {
    for (const sphere of beacons.values()) sphere.visible(false)
  }

  let storyFocus = 'overview'
  let viewingSquare = false
  let currentLocation: SkyLocation = SKY_PRESETS.spring
  let currentView: View = OVERVIEW
  let activeStage: { placeId: string; mode: StageMode; progress: number } | null = null
  let currentLight: DayLight = dayAt(currentMinutes, currentLocation)

  const updateStages = (dt: number) => {
    for (const [placeId, stage] of placeStages) {
      if (activeStage?.placeId === placeId) stage.update(currentMinutes, activeStage.mode, activeStage.progress, dt)
      else stage.update(currentMinutes, 'idle', 0, dt)
    }
  }

  const cameraEye = (): Vec3 => {
    const p = room.camera.transform.localPosition
    return [p.x, p.y, p.z]
  }

  const refreshSkyAndLight = (): DayLight => {
    currentLight = dayAt(currentMinutes, currentLocation)
    room.setSky(currentLight.skyHex)
    room.setSun({
      at: currentLight.sunAt,
      intensity: currentLight.sunIntensity,
      colour: currentLight.sunColour,
      skyColour: currentLight.skyColour,
      skyIntensity: currentLight.skyIntensity,
      groundColour: currentLight.groundColour,
    })
    skyRig.update(currentLight, cameraEye())
    room.finishLight(finishLightOf(currentLight))
    for (const lamp of lamps) lamp.setGlow(currentLight.lampGlow)
    for (const light of clockLights) light.shine(currentLight.lampGlow * 40)
    turnHands(currentLight.minutes)
    return currentLight
  }

  const applyDay = (minutes: number): DayLight => {
    currentMinutes = minutes
    const light = refreshSkyAndLight()
    updateStages(0)
    return light
  }

  const setLocation = (location: SkyLocation): DayLight => {
    currentLocation = location
    return refreshSkyAndLight()
  }

  const lookAtView = (view: View, seconds: number) => {
    currentView = view
    room.look(view, seconds)
    const eye = seconds === 0 ? view.from : cameraEye()
    skyRig.update(currentLight, eye)
    lod.update(eye)
  }

  const squareFov = () => {
    const halfTan = Math.max(Math.tan((40 * Math.PI) / 360), 7.5 / (13.0 * Math.max(0.4, room.aspect())))
    return Math.min(85, (Math.atan(halfTan) * 360) / Math.PI)
  }

  const focusPlace = (placeId: string, seconds = 0.5) => {
    viewingSquare = placeId === 'square'
    if (placeId === 'overview') {
      clearFor()
      lookAtView(OVERVIEW, seconds)
      return
    }
    const place = town.places[placeId]
    clearFor(place)
    if (!place) {
      lookAtView(OVERVIEW, seconds)
      return
    }
    const fov = placeId === 'square' ? squareFov() : 40
    lookAtView({ from: place.camera_spot, at: place.camera_look_at, fov }, seconds)
  }

  const setView = (preset: CameraPreset, seconds = 0.45) => {
    if (
      preset === 'bakery' ||
      preset === 'potion_shop' ||
      preset === 'square' ||
      preset === 'market_stall' ||
      preset === 'bandstand' ||
      preset === 'station'
    ) {
      focusPlace(preset, seconds)
      return
    }
    viewingSquare = false
    clearFor()
    lookAtView(CAMERA_PRESETS[preset], seconds)
  }

  const orbit = (dYawDeg: number, dPitchDeg: number) => {
    const [fx, fy, fz] = currentView.from
    const [ax, ay, az] = currentView.at
    const dx = ax - fx
    const dy = ay - fy
    const dz = az - fz
    const dist = Math.hypot(dx, dy, dz)
    const yaw = Math.atan2(dx, dz) + (dYawDeg * Math.PI) / 180
    const pitch = Math.max(-0.55, Math.min(1.15, Math.asin(Math.max(-1, Math.min(1, dy / dist))) + (dPitchDeg * Math.PI) / 180))
    const cp = Math.cos(pitch)
    lookAtView(
      {
        from: currentView.from,
        at: [fx + Math.sin(yaw) * cp * dist, fy + Math.sin(pitch) * dist, fz + Math.cos(yaw) * cp * dist],
        fov: currentView.fov,
      },
      0,
    )
  }

  const step = (dt: number) => {
    const eye = cameraEye()
    skyRig.update(currentLight, eye)
    room.finishLight(finishLightOf(currentLight))
    lod.update(eye)
    if (viewingSquare) {
      const nextFov = squareFov()
      if (Math.abs(nextFov - currentView.fov) > 0.25) lookAtView({ ...currentView, fov: nextFov }, 0)
    }
    updateStages(dt)
  }

  const poseBeat = (beat: TownBeat, snap = false) => {
    activeStage = beat.stage ?? null
    applyDay(beat.minutes)
    if (snap || beat.focus !== storyFocus) {
      storyFocus = beat.focus
      focusPlace(beat.focus, snap ? 0 : 0.35)
    }
    walker.visible(!beat.stage)
    if (beat.walker) {
      const [wx, wy, wz] = interpolatePath(town, beat.walker.fromNode, beat.walker.toNode, beat.walker.progress)
      const bounce = beat.walker.mood === 'pleased' ? 0.35 : 0
      walker.place(wx, wy + bounce, wz)
      const tilt = beat.walker.mood === 'yawn' ? 18 : beat.walker.mood === 'grumpy' ? -10 : 0
      walker.turn(0, tilt)
      walker.pose(beat.walker.mood === 'walk' ? 'walk' : 'idle', beat.walker.progress)
    } else {
      walker.place(0, 0, 4.5)
      walker.turn(0, 0)
      walker.pose('idle', 0)
    }
    hideBeacons()
    if (beat.badge && !beat.stage) {
      const place = town.places[beat.badge.placeId]!
      let sphere = beacons.get(beat.badge.colour)
      if (!sphere) {
        sphere = room.add('ball', { colour: beat.badge.colour, at: [0, -10, 0], size: [1.1, 1.1, 1.1], glow: 0.8 })
        beacons.set(beat.badge.colour, sphere)
      }
      sphere.visible(true)
      sphere.place(place.stand_spot[0], 3.8, place.stand_spot[2])
    }
  }

  const reset = () => {
    activeStage = null
    walker.visible(true)
    walker.place(0, 0, 4.5)
    walker.turn(0, 0)
    walker.pose('idle', 0)
    hideBeacons()
    clearFor()
    storyFocus = 'overview'
    viewingSquare = false
    lookAtView(OVERVIEW, 0)
    for (const lamp of lamps) lamp.setGlow(currentLight.lampGlow)
    updateStages(0)
  }

  applyDay(480)
  reset()
  return { applyDay, setLocation, focusPlace, setView, orbit, step, poseBeat, reset }
}
