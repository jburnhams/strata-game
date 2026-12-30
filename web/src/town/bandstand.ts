// Bandstand stage: Percy (`penguin:shopper`) conducts Barnaby (`bear:shopper` + `drum`) and Velvet (`cat:shopper` + `trumpet`)
// on the raised deck (`y = 0.56`) for Duck and Hedgehog; on `clash`, Kip (`frog:shopper`) kicks a soccer ball through the band.

import { etchModelUrl } from '../api'
import { openPuffs, type Room } from '../engine'
import type { PlacedBuilding } from './layout'
import { clamp01, createShopper, fallbackAnimal, lerp, type PlaceStage, type ShopperSpec, shopperUrls, type StageMode } from './stage'

const DECK_Y = 0.56

const VELVET_SPEC: ShopperSpec = {
  species: 'cat',
  item: 'trumpet',
  itemScale: 0.78,
  fallbackBody: '#d98a4a',
  fallbackCoat: '#4d406b',
  fallbackItemColour: '#e6b83a',
  queuePos: [0.85, -0.15],
  buyStart: 0,
  leaveStart: 1,
  scale: 0.9,
}

/** Extra actor, instrument, and clash-prop URLs requested alongside the main town models. */
export const bandstandUrls = () => [
  etchModelUrl('penguin', 'shopper'),
  etchModelUrl('bear', 'shopper'),
  etchModelUrl('drum'),
  ...shopperUrls([VELVET_SPEC]),
  etchModelUrl('duck', 'shopper'),
  etchModelUrl('hedgehog', 'shopper'),
  etchModelUrl('frog', 'shopper'),
  etchModelUrl('soccer ball'),
]

export function createBandstandStage(room: Room, building: PlacedBuilding): PlaceStage {
  const bx = building.x
  const bz = building.z
  const puffs = openPuffs(room)

  const lamp = room.lamp({ at: [bx, 2.05, bz], colour: '#ffe09b', strength: 0, reach: 10 })

  const percy = room.model(etchModelUrl('penguin', 'shopper'), {
    at: [bx, DECK_Y, bz + 0.52],
    turn: 0,
    scale: 0.95,
    unique: true,
    instead: on => fallbackAnimal(room, on, '#2b3440', '#f2f0e6'),
  })
  const barnaby = room.model(etchModelUrl('bear', 'shopper'), {
    at: [bx - 0.85, DECK_Y, bz - 0.15],
    turn: 20,
    scale: 0.9,
    unique: true,
    instead: on => fallbackAnimal(room, on, '#6e4526', '#b5832e'),
  })
  const drum = room.model(etchModelUrl('drum'), {
    at: [bx - 0.52, DECK_Y, bz + 0.25],
    scale: 0.9,
    instead: on => room.add('post', { on, colour: '#c44536', at: [0, 0.16, 0], size: [0.4, 0.32, 0.4] }),
  })
  const velvet = createShopper(room, VELVET_SPEC, [bx + 0.85, DECK_Y, bz - 0.15], -20)

  const duck = room.model(etchModelUrl('duck', 'shopper'), {
    at: [bx - 1.25, 0, bz + 2.35],
    turn: 155,
    scale: 0.92,
    unique: true,
    instead: on => fallbackAnimal(room, on, '#ffd23f', '#3a6d8c'),
  })
  const hedgehog = room.model(etchModelUrl('hedgehog', 'shopper'), {
    at: [bx + 1.15, 0, bz + 2.45],
    turn: -155,
    scale: 0.9,
    unique: true,
    instead: on => fallbackAnimal(room, on, '#7a5842', '#4a6b53'),
  })
  const kip = room.model(etchModelUrl('frog', 'shopper'), {
    at: [bx - 3.2, 0, bz + 2.85],
    turn: 90,
    scale: 0.9,
    unique: true,
    instead: on => fallbackAnimal(room, on, '#4e9e4a', '#d98a2b'),
  })
  const ball = room.model(etchModelUrl('soccer ball'), {
    at: [bx - 2.3, 0, bz + 2.65],
    scale: 1.15,
    instead: on => room.add('ball', { on, colour: '#f2f2f2', at: [0, 0.14, 0], size: [0.28, 0.28, 0.28] }),
  })

  let idleT = 0
  let puffTimer = 0
  let lastMode: StageMode = 'idle'
  let lastProgress = -1
  let kicked = false

  const setBandShown = (shown: boolean) => {
    barnaby.visible(shown)
    velvet.root.visible(shown)
    velvet.setCarrying(shown)
    duck.visible(shown)
    hedgehog.visible(shown)
  }

  return {
    update: (minutes, mode: StageMode, progress, dt) => {
      if (mode !== lastMode || progress < lastProgress) {
        puffs.step(10)
        lastMode = mode
        kicked = false
      }
      lastProgress = progress
      puffs.step(dt)
      puffTimer += dt
      const dusk = minutes < 420 || minutes >= 1020

      if (mode === 'on_time') {
        lamp.shine(10)
        setBandShown(true)
        kip.visible(false)
        ball.visible(false)
        drum.place(bx - 0.52, DECK_Y + Math.abs(Math.sin(progress * Math.PI * 10)) * 0.06, bz + 0.25)
        drum.turn(0, 0)
        percy.pose(progress < 0.7 ? 'wave' : 'cheer', (progress * 2.6) % 1)
        barnaby.pose(progress < 0.7 ? 'serve' : 'cheer', (progress * 2.8) % 1)
        velvet.root.pose(progress < 0.7 ? 'carry_idle' : 'cheer', (progress * 2.4) % 1)
        duck.pose(progress < 0.7 ? 'pleased' : 'cheer', (progress * 2.4) % 1)
        hedgehog.pose(progress < 0.7 ? 'pleased' : 'cheer', (progress * 2.2 + 0.25) % 1)
        if (puffTimer >= 0.35) {
          puffTimer = 0
          puffs.burst({
            at: [bx + Math.sin(progress * Math.PI * 4) * 0.65, DECK_Y + 1.35, bz + 0.1],
            colour: '#ffe07a',
            count: 2,
            speed: 0.38,
            size: 0.18,
            way: [0, 1.0, 0],
            weight: -0.25,
            seconds: 1.0,
            glow: 0.75,
          })
        }
        return
      }

      if (mode === 'too_early') {
        lamp.shine(0)
        setBandShown(false)
        kip.visible(false)
        ball.visible(false)
        drum.place(bx - 0.52, DECK_Y, bz + 0.25)
        drum.turn(0, 0)
        percy.pose(progress < 0.55 ? 'yawn' : 'idle', (progress * 2.0) % 1)
        return
      }

      if (mode === 'too_late') {
        lamp.shine(0)
        barnaby.visible(false)
        velvet.root.visible(false)
        velvet.setCarrying(false)
        duck.visible(true)
        hedgehog.visible(true)
        kip.visible(false)
        ball.visible(false)
        drum.place(bx - 0.52, DECK_Y, bz + 0.25)
        drum.turn(0, 0)
        percy.pose('sleep', (progress * 1.4) % 1)
        duck.pose('impatient', (progress * 2.2) % 1)
        hedgehog.pose('impatient', (progress * 2.1 + 0.3) % 1)
        return
      }

      if (mode === 'wrong_half') {
        lamp.shine(14)
        setBandShown(true)
        kip.visible(false)
        ball.visible(false)
        drum.place(bx - 0.52, DECK_Y, bz + 0.25)
        drum.turn(0, 0)
        percy.pose(progress < 0.5 ? 'startled' : 'yawn', (progress * 2.0) % 1)
        barnaby.pose('yawn', (progress * 1.8) % 1)
        velvet.root.pose('yawn', (progress * 1.9 + 0.2) % 1)
        duck.pose('yawn', (progress * 1.7 + 0.35) % 1)
        hedgehog.pose('yawn', (progress * 1.8 + 0.5) % 1)
        return
      }

      if (mode === 'clash') {
        lamp.shine(10)
        setBandShown(true)
        kip.visible(true)
        ball.visible(true)
        const runT = clamp01(progress / 0.18)
        kip.place(lerp(bx - 3.2, bx - 1.4, runT), 0, bz + 2.85)
        kip.turn(runT < 1 ? 90 : 160)
        kip.pose(runT < 1 ? 'walk' : 'cheer', (progress * 3.0) % 1)
        const kickT = clamp01((progress - 0.18) / 0.55)
        const ballX = lerp(bx - 2.3, bx + 2.6, kickT)
        const ballY = Math.sin(kickT * Math.PI) * 2.1
        const ballZ = lerp(bz + 2.65, bz - 1.8, kickT)
        ball.place(ballX, ballY, ballZ)
        ball.turn(kickT * 540, kickT * 360)
        const hit = progress >= 0.42
        drum.place(bx - 0.52, DECK_Y + (hit ? Math.abs(Math.sin((progress - 0.42) * Math.PI * 6)) * 0.28 : 0), bz + 0.25)
        drum.turn(hit ? 38 : 0, hit ? -24 : 0)
        if (hit && !kicked) {
          kicked = true
          puffs.burst({
            at: [bx - 0.2, DECK_Y + 0.9, bz + 0.2],
            colour: '#f5e7c4',
            count: 6,
            speed: 1.2,
            size: 0.24,
            way: [0.4, 1.0, -0.3],
            weight: 0.35,
            seconds: 1.1,
            glow: 0.55,
          })
        }
        percy.pose('startled', (progress * 3.0) % 1)
        barnaby.pose('startled', (progress * 2.8 + 0.1) % 1)
        velvet.root.pose('startled', (progress * 2.9 + 0.2) % 1)
        duck.pose('startled', (progress * 2.6 + 0.3) % 1)
        hedgehog.pose('startled', (progress * 2.7 + 0.4) % 1)
        return
      }

      idleT = (idleT + dt / 4.0) % 1
      lamp.shine(dusk ? 10 : 0)
      setBandShown(false)
      kip.visible(false)
      ball.visible(false)
      drum.place(bx - 0.52, DECK_Y, bz + 0.25)
      drum.turn(0, 0)
      percy.pose('idle', idleT)
    },
  }
}
