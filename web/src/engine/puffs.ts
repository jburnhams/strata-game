import type { Block, BlockScene } from './block-scene'

export type PuffOptions = {
  readonly at: readonly [x: number, y: number, z: number]
  readonly colour: string
  readonly count: number
  /** Metres a second outwards, and metres across. */
  readonly speed: number
  readonly size: number
  /** Which way they all go, in metres a second, on top of outwards. */
  readonly way?: readonly [x: number, y: number, z: number]
  /** Metres a second gained each second, downwards. Less than 0 rises. */
  readonly weight?: number
  readonly seconds?: number
  readonly glow?: number
  readonly shape?: 'ball' | 'box' | 'cone'
}

type Puff = {
  readonly block: Block
  /** Where to put it back when it is done. */
  readonly pile: Block[]
  readonly at: [x: number, y: number, z: number]
  readonly go: [x: number, y: number, z: number]
  readonly life: number
  readonly size: number
  readonly weight: number
  age: number
}

export type Puffs = {
  readonly burst: (options: PuffOptions) => void
  readonly step: (dt: number) => void
}

/** Most of them there can be at once. Past this a burst is thinner, so a big moment never slows the picture down. */
const MOST = 140

/** Blobs that fly out, slow down and shrink to nothing: smoke, splashes, sparks. They pass through things. */
export function openPuffs(scene: BlockScene): Puffs {
  const flying: Puff[] = []
  const spare = new Map<string, Block[]>()
  let made = 0
  let turn = 0
  return {
    burst: ({ at, colour, count, speed, size, way = [0, 0, 0], weight = 0, seconds = 1, glow = 0.6, shape = 'ball' }) => {
      const key = `${colour} ${glow} ${shape}`
      const pile = spare.get(key) ?? []
      spare.set(key, pile)
      for (let i = 0; i < count; i += 1) {
        let block = pile.pop()
        if (!block) {
          if (made < MOST) made += 1
          else {
            // Another colour's give way, or an evening of many colours would end with none left to make.
            const other = [...spare.values()].find(blocks => blocks.length > 0)?.pop()
            if (!other) return
            other.entity.destroy()
          }
          block = scene.add(shape, { colour, glow, size: [0, 0, 0] })
        }
        block.visible(true)
        // Evenly round a ball by the golden angle, so a burst of any count is even without any chance in it.
        turn += 1
        const up = 1 - (2 * (i + 0.5)) / count
        const across = Math.sqrt(1 - up * up)
        const pace = speed * (0.55 + 0.45 * ((turn * 0.618) % 1))
        const angle = turn * 2.39996
        flying.push({
          block,
          pile,
          at: [...at],
          go: [way[0] + Math.cos(angle) * across * pace, way[1] + up * pace, way[2] + Math.sin(angle) * across * pace],
          life: seconds * (0.7 + 0.3 * ((turn * 0.38) % 1)),
          size: size * (0.6 + 0.4 * ((turn * 0.27) % 1)),
          weight,
          age: 0,
        })
      }
    },
    step: dt => {
      for (let i = flying.length - 1; i >= 0; i -= 1) {
        const puff = flying[i]!
        const { block, at, go } = puff
        puff.age += dt
        if (puff.age >= puff.life) {
          flying.splice(i, 1)
          block.visible(false)
          puff.pile.push(block)
          continue
        }
        const slow = Math.exp(-2.2 * dt)
        go[0] *= slow
        go[1] = go[1] * slow - puff.weight * dt
        go[2] *= slow
        for (const n of [0, 1, 2] as const) at[n] += go[n] * dt
        const t = puff.age / puff.life
        const size = puff.size * Math.min(1, t * 8) * (1 - t * t)
        block.place(...at)
        block.scale(size, size, size)
      }
    },
  }
}
