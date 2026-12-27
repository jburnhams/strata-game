// Shared miniature 3D town renderer built on `web/src/engine` (no direct `@ignifx/*` imports).
// Loads Etch models when approved and always supplies charming plain-shape fallbacks so games run offline.

import { etchModelUrl } from '../api'
import type { Block, Lamp, Room, View } from '../engine'
import { dayAt } from './day'
import { findPath, type PlacedBuilding, type TownDocument, type Vec3 } from './layout'

export type Mood = 'idle' | 'walk' | 'pleased' | 'startled' | 'yawn' | 'grumpy'

export type TownBeat = {
  readonly minutes: number
  readonly focus: string
  readonly walker?: { readonly fromNode: string; readonly toNode: string; readonly progress: number; readonly mood: Mood }
  readonly badge?: { readonly placeId: string; readonly colour: string }
}

export type TownStage = {
  readonly applyDay: (minutes: number) => void
  readonly focusPlace: (placeId: string, seconds?: number) => void
  readonly poseBeat: (beat: TownBeat, snap?: boolean) => void
  readonly reset: () => void
}

export const OVERVIEW: View = { from: [0, 26, -38], at: [0, 1.5, 0], fov: 36 }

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

/** Open a miniature 3D town inside `room`. Pure `applyDay` / `poseBeat` calls make rewinding exact. */
export function openTown(room: Room, town: TownDocument, unlockedLevel: number, requiredPlaces: readonly string[] = []): TownStage {
  const requiredBuildings = new Set(requiredPlaces.map(id => town.places[id]?.target_id).filter(Boolean))

  for (const patch of town.patches) {
    room.add('box', {
      colour: SURFACE_COLOURS[patch.surface]!,
      at: [patch.x, patch.y - 0.1, patch.z],
      size: [patch.width_m, 0.2, patch.depth_m],
    })
  }

  for (const b of town.buildings) {
    if (b.unlock_level > unlockedLevel && !requiredBuildings.has(b.id)) continue
    room.model(etchModelUrl(b.asset.etch_name, b.asset.variant), {
      at: [b.x, b.y, b.z],
      turn: b.yaw_deg,
      instead: on => buildFallbackBuilding(room, b, on),
    })
  }

  // Prominent 3D clock face mounted on the front (south/camera-facing -Z side) of the central Clock Tower.
  const tower = town.buildings.find(b => b.building_type === 'clock_tower')!
  const faceMount = room.group()
  faceMount.place(tower.x, tower.size_m[1] * 0.66, tower.z - tower.size_m[2] * 0.5 - 0.22)
  room.board([2.9, 2.9], [256, 256], drawClockFace, faceMount)

  const hourPivot = room.group(faceMount)
  hourPivot.place(0, 0, -0.06)
  room.add('box', { colour: '#2b241d', at: [0, 0.42, 0], size: [0.16, 0.85, 0.08], on: hourPivot })

  const minutePivot = room.group(faceMount)
  minutePivot.place(0, 0, -0.1)
  room.add('box', { colour: '#9e2b25', at: [0, 0.58, 0], size: [0.11, 1.18, 0.08], on: minutePivot })

  // Street lamps that turn on at dusk and stay lit overnight.
  const lamps: { light: Lamp; bulb: Block }[] = town.lamps.map(([lx, ly, lz]) => {
    room.add('post', { colour: '#2c3038', at: [lx, ly + 1.6, lz], size: [0.16, 3.2, 0.16] })
    const bulb = room.add('ball', { colour: '#ffdf8e', at: [lx, ly + 3.35, lz], size: [0.46, 0.46, 0.46], glow: 0.4 })
    const light = room.lamp({ at: [lx, ly + 3.3, lz], colour: '#ffcf7a', strength: 0, reach: 14 })
    return { light, bulb }
  })

  // Townsperson walking between places along A* footpaths.
  const walker = room.model(etchModelUrl('fox shopper', 'standing'), {
    at: [0, 0, 4.5],
    unique: true,
    instead: on => buildWalkerFallback(room, on),
  })

  // Outcome beacons keyed by colour so each outcome renders its own supplied badge colour.
  const beacons = new Map<string, Block>()
  const hideBeacons = () => {
    for (const sphere of beacons.values()) sphere.visible(false)
  }
  let currentFocus = 'overview'

  const applyDay = (minutes: number) => {
    const light = dayAt(minutes)
    room.setSky(light.skyHex)
    room.setSun({
      at: light.sunAt,
      intensity: light.sunIntensity,
      colour: light.sunColour,
      skyColour: light.skyColour,
      skyIntensity: light.skyIntensity,
    })
    for (const lamp of lamps) {
      lamp.light.shine(light.lampGlow * 18)
      const s = 0.85 + light.lampGlow * 0.35
      lamp.bulb.scale(s, s, s)
    }
    const minDeg = (light.minutes % 60) * 6
    const hourDeg = ((light.minutes % 720) / 720) * 360
    // Camera faces +Z from -Z, so rolling clockwise around -Z is positive roll here.
    minutePivot.turn(0, 0, minDeg)
    hourPivot.turn(0, 0, hourDeg)
  }

  const focusPlace = (placeId: string, seconds = 0.5) => {
    currentFocus = placeId
    if (placeId === 'overview') {
      room.look(OVERVIEW, seconds)
      return
    }
    const place = town.places[placeId]
    if (!place) {
      currentFocus = 'overview'
      room.look(OVERVIEW, seconds)
      return
    }
    room.look({ from: place.camera_spot, at: place.camera_look_at, fov: 36 }, seconds)
  }

  const poseBeat = (beat: TownBeat, snap = false) => {
    applyDay(beat.minutes)
    if (snap || beat.focus !== currentFocus) {
      focusPlace(beat.focus, snap ? 0 : 0.35)
    }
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
    if (beat.badge) {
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
    walker.place(0, 0, 4.5)
    walker.turn(0, 0)
    walker.pose('idle', 0)
    hideBeacons()
    currentFocus = 'overview'
    room.look(OVERVIEW, 0)
  }

  applyDay(480)
  reset()
  return { applyDay, focusPlace, poseBeat, reset }
}
