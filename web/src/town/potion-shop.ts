// Bramble's Potion Shop stage inside Turn the Day: the shared shop (`../potion-shop`) with glowing lanterns, magical sparkles,
// a two-sided OPEN/CLOSED sign, Bramble behind the counter, and a visiting penguin shopper.
import { openPuffs, type Room } from '../engine'
import { bramble, customerUrl, furnish, type Placing, placed, POTION_COUNTER, POTION_SHOP, shell } from '../potion-shop'
import type { PlacedBuilding } from './layout'

export type PotionShopStage = {
  readonly update: (minutes: number, dt: number) => void
}

/** Metres of the square for each metre of the shared potion shop plan. */
const SCALE = 0.75
const VISITOR = () => customerUrl('penguin')

/** Extra actor model requested alongside the shared shop URLs. */
export const potionQueueUrls = () => [VISITOR()]

const drawSign = (pen: CanvasRenderingContext2D, isOpen: boolean) => {
  pen.clearRect(0, 0, 256, 102)
  pen.fillStyle = isOpen ? '#5b2c6f' : '#7b2626'
  pen.beginPath()
  pen.roundRect(6, 6, 244, 90, 14)
  pen.fill()
  pen.strokeStyle = '#f8e9c9'
  pen.lineWidth = 6
  pen.stroke()
  pen.fillStyle = '#fff8e8'
  pen.font = 'bold 46px sans-serif'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillText(isOpen ? 'OPEN' : 'CLOSED', 128, 52)
}

export function createPotionShopStage(room: Room, building: PlacedBuilding): PotionShopStage {
  const bx = building.x
  const placing: Placing = { at: [bx, 0, building.z + 0.7], scale: SCALE }
  shell(room, placing)
  furnish(room, placing)
  const counterAt = placed(placing, POTION_COUNTER.at)
  const puffs = openPuffs(room)

  const lamps = POTION_SHOP.lanterns.map(lantern => {
    const [lx, ly, lz] = placed(placing, lantern.at)
    return room.lamp({ at: [lx, ly - 0.85 * SCALE, lz], colour: '#c988ff', strength: 0, reach: 9 })
  })

  // Two-sided hanging signboard readable from both the Potion Shop close-up (+Z) and the Overview camera (-Z).
  let signOpen = false
  const signRoot = room.group()
  signRoot.place(bx, 2.35, counterAt[2] + 0.55)
  room.add('box', { on: signRoot, colour: '#4b311e', at: [0, 0, 0], size: [1.44, 0.6, 0.06] })
  const signFront = room.board([1.4, 0.56], [256, 102], pen => drawSign(pen, signOpen), signRoot)
  signFront.block.place(0, 0, 0.036)
  signFront.block.turn(180)
  const signBack = room.board([1.4, 0.56], [256, 102], pen => drawSign(pen, signOpen), signRoot)
  signBack.block.place(0, 0, -0.036)

  const { toad } = bramble(room, placed(placing, POTION_SHOP.bramble.at), 0, SCALE)
  const visitor = room.model(VISITOR(), {
    at: [bx - 0.55, 0, counterAt[2] + 1.45],
    turn: 180,
    scale: SCALE,
    unique: true,
    instead: on => {
      room.add('post', { on, colour: '#46607a', at: [0, 0.52, 0], size: [0.42, 0.72, 0.34] })
      room.add('ball', { on, colour: '#e6c29a', at: [0, 1.08, 0], size: [0.4, 0.4, 0.38] })
    },
  })

  let idleT = 0
  let puffTimer = 0

  return {
    update: (minutes, dt) => {
      const isOpen = minutes >= 540 && minutes < 1080
      if (isOpen !== signOpen) {
        signOpen = isOpen
        signFront.redraw()
        signBack.redraw()
      }
      const dusk = minutes < 420 || minutes >= 1020
      const glow = isOpen ? (dusk ? 12 : 5) : dusk ? 4 : 0
      for (const lamp of lamps) lamp.shine(glow)

      idleT = (idleT + dt / 4.0) % 1
      toad.pose(isOpen ? 'idle' : 'sleep', idleT)
      visitor.visible(isOpen)
      visitor.pose('idle', idleT)

      puffs.step(dt)
      puffTimer += dt
      if (isOpen && puffTimer >= 0.65) {
        puffTimer = 0
        puffs.burst({
          at: [counterAt[0] + 0.35, 0.95, counterAt[2]],
          colour: '#d99bff',
          count: 1,
          speed: 0.22,
          size: 0.16,
          way: [0.04, 1.0, 0],
          weight: -0.15,
          seconds: 1.2,
          glow: 0.5,
        })
      }
    },
  }
}
