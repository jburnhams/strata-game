// Who walks the maze and what they are after: Hazel, a red squirrel who buries treats and forgets where, and a
// different treat for each chapter. All models are Etch's; plain shapes stand in until they load.
import { etchModelUrl } from '../../api'
import type { Block, BlockScene } from '../../engine'

/** The moves of Etch's standing animals the maze uses, and how long each takes once through, in seconds. */
export const MOVES = { idle: 2.4, walk: 0.8, jump: 1.1, shiver: 0.8, peer: 2.6 } as const
export type Move = keyof typeof MOVES

/** One for each chapter in turn, by their names in Etch. */
export const TREATS = ['golden acorn', 'hazelnut stump', 'giant pine cone', 'walnut cake', 'berry jam', 'toadstool basket']

const HAZEL = ['squirrel', 'standing'] as const

/** Every model of Hazel's and of the treats. */
export const castUrls = () => [etchModelUrl(...HAZEL), ...TREATS.map(name => etchModelUrl(name))]

export function addHazel(scene: BlockScene, on: Block): Block {
  return scene.model(etchModelUrl(...HAZEL), {
    on,
    scale: 0.7,
    instead: block => {
      scene.add('post', { colour: '#b4532a', at: [0, 0.25, 0], size: [0.36, 0.45, 0.36], on: block })
      scene.add('ball', { colour: '#b4532a', at: [0, 0.62, 0.02], size: [0.36, 0.34, 0.34], on: block })
      for (const x of [-0.1, 0.1]) scene.add('ball', { colour: '#7a2e18', at: [x, 0.83, 0], size: [0.08, 0.18, 0.08], on: block })
      // The face and the brush, so which way she is going can be seen from above.
      scene.add('ball', { colour: '#f2e2c6', at: [0, 0.58, 0.18], size: [0.18, 0.14, 0.12], on: block })
      scene.add('ball', { colour: '#b4532a', at: [0, 0.45, -0.3], size: [0.28, 0.6, 0.26], on: block })
    },
  })
}

export function addTreat(scene: BlockScene, name: string, on: Block): Block {
  return scene.model(etchModelUrl(name), {
    on,
    instead: block => {
      scene.add('ball', { colour: '#ffc933', at: [0, 0.22, 0], size: [0.34, 0.4, 0.34], glow: 0.4, on: block })
      scene.add('ball', { colour: '#8d5524', at: [0, 0.42, 0], size: [0.4, 0.2, 0.4], on: block })
    },
  })
}
