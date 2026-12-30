// Station stage: Cinder (`dragon:shopper`), two-sided ALL ABOARD/WAITING sign, platform bench and lamp,
// Rusty (`fox:shopper` + `suitcase`) & Captain Edd (`otter:shopper` + `luggage`), and the live puffing `steam train`.

import { etchModelUrl } from '../api'
import { type ModelBlock, openPuffs, type Room } from '../engine'
import type { PlacedBuilding, TownFixture } from './layout'
import {
  clamp01,
  createHangingSign,
  createShopper,
  fallbackAnimal,
  lerp,
  type PlaceStage,
  type ShopperSpec,
  shopperUrls,
  type StageMode,
} from './stage'

const PASSENGERS: readonly ShopperSpec[] = [
  {
    species: 'fox',
    item: 'suitcase',
    itemScale: 0.78,
    fallbackBody: '#d46a2c',
    fallbackCoat: '#3c5a6e',
    fallbackItemColour: '#8b4c2e',
    queuePos: [-1.1, 2.4],
    buyStart: 0.05,
    leaveStart: 0.48,
    scale: 0.92,
  },
  {
    species: 'otter',
    item: 'luggage',
    itemScale: 0.78,
    fallbackBody: '#7a5234',
    fallbackCoat: '#2f5e6e',
    fallbackItemColour: '#3e5e7a',
    queuePos: [0.35, 2.4],
    buyStart: 0.14,
    leaveStart: 0.48,
    scale: 0.92,
  },
]

/** Extra actor, bench, and luggage URLs requested alongside the main town models (the train fixture is reused). */
export const stationUrls = () => [etchModelUrl('dragon', 'shopper'), etchModelUrl('bench', 'town'), ...shopperUrls(PASSENGERS)]

export function createStationStage(
  room: Room,
  building: PlacedBuilding,
  train: ModelBlock,
  trainFixture: Pick<TownFixture, 'at' | 'turn'>,
): PlaceStage {
  const sx = building.x
  const sz = building.z
  const [trainHomeX, trainY, trackZ] = trainFixture.at
  const trainTurn = trainFixture.turn
  const puffs = openPuffs(room)

  const sign = createHangingSign(room, {
    at: [sx, 3.05, sz + 2.35],
    openBg: '#1e5b73',
    openText: 'ALL ABOARD',
    closedText: 'WAITING',
  })
  const lamp = room.lamp({ at: [sx + 0.6, 2.7, sz + 3.2], colour: '#ffe0a0', strength: 0, reach: 10 })

  room.model(etchModelUrl('bench', 'town'), {
    at: [sx - 1.5, 0, sz + 3.0],
    scale: 0.9,
    instead: on => room.add('box', { on, colour: '#6e4d32', at: [0, 0.35, 0], size: [1.5, 0.7, 0.5] }),
  })

  const cinder = room.model(etchModelUrl('dragon', 'shopper'), {
    at: [sx + 0.9, 0, sz + 3.5],
    turn: 10,
    scale: 0.95,
    unique: true,
    instead: on => fallbackAnimal(room, on, '#2d7a5e', '#b84434'),
  })

  const passengers = PASSENGERS.map(spec => createShopper(room, spec, [sx + spec.queuePos[0], 0, sz + spec.queuePos[1]], 0))

  let idleT = 0
  let puffTimer = 0
  let lastMode: StageMode = 'idle'
  let lastProgress = -1

  const steamAt = (trainX: number, count = 2, colour = '#f0f0eb') => {
    puffs.burst({
      at: [trainX, trainY + 1.06, trackZ],
      colour,
      count,
      speed: 0.45,
      size: 0.3,
      way: [-0.2, 1.0, 0],
      weight: -0.22,
      seconds: 1.25,
      glow: 0.15,
    })
  }

  return {
    update: (minutes, mode: StageMode, progress, dt) => {
      if (mode !== lastMode || progress < lastProgress) {
        puffs.step(10)
        lastMode = mode
      }
      lastProgress = progress
      puffs.step(dt)
      puffTimer += dt
      const dusk = minutes < 420 || minutes >= 1020

      if (mode === 'on_time') {
        sign.setOpen(true)
        lamp.shine(dusk ? 12 : 4)
        const departT = clamp01((progress - 0.48) / 0.52)
        const trainX = lerp(trainHomeX, trainHomeX + 4.0, departT)
        train.place(trainX, trainY, trackZ)
        train.turn(trainTurn)
        if (puffTimer >= 0.25) {
          puffTimer = 0
          steamAt(trainX, departT > 0 ? 3 : 1)
        }
        cinder.pose(progress < 0.48 ? 'wave' : 'cheer', (progress * 2.4) % 1)
        for (const [idx, p] of passengers.entries()) {
          if (progress >= p.spec.leaveStart) {
            p.root.visible(false)
            p.setCarrying(false)
          } else {
            const walkT = clamp01((progress - p.spec.buyStart) / 0.32)
            p.root.visible(true)
            p.root.place(
              lerp(sx + p.spec.queuePos[0], sx + p.spec.queuePos[0] + 2.6, walkT),
              0,
              lerp(sz + p.spec.queuePos[1], trackZ - 1.15, walkT),
            )
            p.root.turn(52)
            p.setCarrying(true)
            p.root.pose(walkT < 1 ? 'carry_walk' : 'carry_idle', (progress * 2.4 + idx * 0.25) % 1)
          }
        }
        return
      }

      if (mode === 'too_early') {
        sign.setOpen(false)
        lamp.shine(dusk ? 12 : 0)
        train.place(trainHomeX + 3.7, trainY, trackZ)
        train.turn(trainTurn)
        cinder.pose('yawn', (progress * 1.9) % 1)
        for (const p of passengers) {
          p.root.visible(false)
          p.setCarrying(false)
        }
        return
      }

      if (mode === 'too_late') {
        sign.setOpen(false)
        lamp.shine(dusk ? 12 : 4)
        const trainX = lerp(trainHomeX + 0.4, trainHomeX + 3.0, progress)
        train.place(trainX, trainY, trackZ)
        train.turn(trainTurn)
        if (puffTimer >= 0.38) {
          puffTimer = 0
          steamAt(trainX, 1)
        }
        cinder.pose(progress < 0.4 ? 'startled' : 'impatient', (progress * 2.2) % 1)
        for (const [idx, p] of passengers.entries()) {
          p.root.visible(true)
          p.root.place(sx + p.spec.queuePos[0] + 2.6, 0, trackZ - 1.4)
          p.root.turn(0)
          p.setCarrying(true)
          p.root.pose('impatient', (progress * 2.3 + idx * 0.3) % 1)
        }
        return
      }

      if (mode === 'wrong_half') {
        sign.setOpen(false)
        lamp.shine(14)
        train.place(trainHomeX, trainY, trackZ)
        train.turn(trainTurn)
        cinder.pose(progress < 0.5 ? 'yawn' : 'sleep', (progress * 1.8) % 1)
        for (const [idx, p] of passengers.entries()) {
          p.root.visible(true)
          p.root.place(sx + p.spec.queuePos[0], 0, sz + p.spec.queuePos[1])
          p.root.turn(0)
          p.setCarrying(true)
          p.root.pose('yawn', (progress * 1.9 + idx * 0.25) % 1)
        }
        return
      }

      if (mode === 'clash') {
        sign.setOpen(Math.floor(progress * 10) % 2 === 0)
        lamp.shine(10)
        const joltX = trainHomeX + Math.sin(progress * Math.PI * 10) * 0.85
        train.place(joltX, trainY, trackZ)
        train.turn(trainTurn)
        if (puffTimer >= 0.18) {
          puffTimer = 0
          steamAt(joltX, 3, '#d9d4cc')
        }
        cinder.pose('startled', (progress * 3.0) % 1)
        for (const [idx, p] of passengers.entries()) {
          p.root.visible(true)
          p.root.place(sx + p.spec.queuePos[0], 0, sz + p.spec.queuePos[1] + 0.5)
          p.root.turn(0)
          p.setCarrying(true)
          p.root.pose('startled', (progress * 2.8 + idx * 0.2) % 1)
        }
        return
      }

      idleT = (idleT + dt / 4.0) % 1
      sign.setOpen(false)
      lamp.shine(dusk ? 12 : 0)
      train.place(trainHomeX, trainY, trackZ)
      train.turn(trainTurn)
      cinder.pose('idle', idleT)
      for (const p of passengers) {
        p.root.visible(false)
        p.setCarrying(false)
      }
    },
  }
}
