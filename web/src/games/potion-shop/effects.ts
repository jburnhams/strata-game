// What each potion does to the customer and to the shop, as strongly as it was poured. An effect is a few acts, one after
// another; each is worked out from how far through it is, so nothing here has to be tidied up by hand if it is skipped.
import type { SoundName } from './assets'
import type { Thing } from './rules'
import { RAINBOW, type Shop, THING_COLOURS } from './shop'

export type Act = {
  readonly seconds: number
  readonly start?: () => void
  /** `t` goes from 0 to 1. */
  readonly step?: (t: number, dt: number) => void
  /** Also when it is skipped. */
  readonly end?: () => void
}
export type Play = (name: SoundName, loud?: number, pitch?: number) => void

const { sin, PI, max, min } = Math
const ease = (t: number) => t * t * (3 - 2 * t)
const HEAD = 1.35
const FLOOR_TO_CEILING = 1.55 // how far a customer can rise before their hat meets the ceiling

/** `strength` is 1 when it is just right, less for too little and up to 3 for too much. */
type Effect = (shop: Shop, strength: number, play: Play) => Act[]

const cloud: Effect = (shop, strength, play) => {
  const { room, loose, puffs } = shop
  const who = shop.customer
  const puff = (y: number, count: number) =>
    puffs.burst({ at: [-1.15, y, -0.1], colour: THING_COLOURS.cloud, count, speed: 1.2, size: 0.3, seconds: 0.9, weight: -0.3, glow: 0.3 })
  if (strength < 1) {
    // A hop that hangs a moment too long.
    const high = 0.15 + 0.5 * strength
    return [
      {
        seconds: 0.5 + strength,
        start: () => {
          who().act('float')
          play('float', 0.6, 1.3)
        },
        step: t => {
          who().place(0, high * (t < 0.25 ? ease(t * 4) : t < 0.85 ? 1 : 1 - ((t - 0.85) / 0.15) ** 2), 0)
          who().turn(0, 0, sin(t * PI * 2) * 5)
        },
        end: () => who().place(0, 0, 0),
      },
      {
        seconds: 1.3,
        start: () => {
          play('thud', 0.8)
          puff(0.1, 8)
          room.shake(0.015)
          who().act('grumpy')
        },
        step: t => who().squash(1 - 0.28 * Math.exp(-t * 9) * Math.cos(t * 26)),
        end: () => who().squash(1),
      },
    ]
  }
  if (strength === 1) {
    return [
      {
        seconds: 3.6,
        start: () => {
          who().act('float')
          play('float', 0.8)
          puff(0.2, 14)
        },
        step: t => {
          const up = ease(min(1, t * 4)) * (1 - ease(max(0, t * 6 - 5)))
          who().place(0, up * (0.32 + 0.06 * sin(t * PI * 5)), 0)
          who().turn(360 * ease(max(0, min(1, t * 1.6 - 0.4))), 0, 0)
        },
        end: () => {
          who().place(0, 0, 0)
          who().turn(0)
        },
      },
    ]
  }
  // Gravity goes off. Everything loose drifts to the ceiling, and then it comes back on.
  const pull = 0.35 + 0.5 * (strength - 1)
  const hang = 2.4 + min(1.6, strength - 1)
  let spin = 0
  return [
    {
      seconds: 1,
      start: () => {
        who().act('float')
        play('float', 1, 0.8)
        puff(0.6, 20)
      },
      step: t => who().place(0, 0.3 * ease(t), 0),
    },
    {
      seconds: hang,
      start: () => {
        play('gravityOff', 1)
        room.gravity(pull)
        loose.forEach((thing, n) =>
          thing.push(
            [sin(n * 7) * 0.35, 0.4 + 0.35 * sin(n * 3) ** 2, -0.35 - 0.6 * sin(n * 5) ** 2],
            [sin(n) * 1.4, sin(n * 2) * 1.4, sin(n * 4) * 1.4],
          ),
        )
      },
      step: (t, dt) => {
        spin += dt * 70
        who().place(0, 0.3 + (FLOOR_TO_CEILING - 0.3) * ease(min(1, t * 1.7)), 0)
        who().turn(spin * 0.7, 0, 178 * ease(min(1, t * 1.7)))
      },
    },
    {
      // The moment everyone sees what is about to happen.
      seconds: 0.45,
      start: () => {
        play('oh', 1)
        room.gravity(0)
        who().act('startled')
      },
    },
    {
      seconds: 0.42,
      start: () => room.gravity(-14),
      step: t => {
        who().place(0, FLOOR_TO_CEILING * (1 - t * t), 0)
        who().turn(spin * 0.7, 0, 178 * (1 - t * 0.5))
      },
    },
    {
      seconds: 2.4,
      start: () => {
        play('crash', 1)
        room.shake(0.09)
        puff(0.15, 24)
        who().act('grumpy')
      },
      step: t => {
        const up = ease(max(0, min(1, t * 2.4 - 0.9))) // flat on the floor for a moment first
        who().place(0, -0.55 * (1 - up), 0)
        who().turn(spin * 0.7 * (1 - up), 0, 89 * (1 - up))
        who().squash(1 - 0.45 * Math.exp(-t * 8) * Math.cos(t * 30))
      },
      end: () => {
        who().turn(0)
        who().squash(1)
        room.gravity(-9.81)
      },
    },
  ]
}

const giggles: Effect = (shop, strength, play) => {
  const who = shop.customer
  if (strength < 1) {
    return [
      {
        seconds: 0.7 + strength,
        start: () => (who().act('laugh', 0.6), play('hm')),
        step: t => who().squash(1 - 0.05 * strength * sin(t * PI)),
      },
    ]
  }
  // Each laugh lifts them off the floor. When it is too much, everything else comes up as well.
  const laughs = strength === 1 ? 4 : 5 + Math.round(strength)
  const much = strength - 1
  return Array.from({ length: laughs }, (_, n): Act => {
    const force = much && min(1, 0.35 + (n / laughs) * 0.9) * (0.7 + 0.4 * much)
    return {
      seconds: 0.48,
      start: () => {
        who().act('laugh', 1.6)
        play('laugh', 0.7 + 0.3 * force, 0.9 + 0.06 * n)
        if (!force) return
        play('thud', force)
        shop.room.shake(0.05 * force)
        shop.swing((n % 2 ? -1 : 1) * force * 1.4)
        shop.loose.forEach((thing, i) =>
          thing.push(
            [sin(i * 3 + n) * 0.7 * force, (1.4 + sin(i * 5 + n)) * force, -0.75 * force * (0.4 + sin(i + n) ** 2)],
            [sin(i) * 3 * force, 0, sin(i * 2) * 4 * force],
          ),
        )
        shop.puffs.burst({
          at: [-1.15, 0.05, -0.2],
          colour: '#b39878',
          count: 8,
          speed: 1.6 * force + 0.4,
          size: 0.14,
          seconds: 0.5,
          glow: 0,
        })
      },
      step: t => {
        who().place(0, (0.16 + 0.3 * force) * sin(t * PI), 0)
        who().squash(1 + 0.12 * sin(t * PI) - 0.2 * Math.exp(-t * 14))
        who().turn(0, -8 * sin(t * PI), (n % 2 ? 7 : -7) * sin(t * PI))
      },
      end: () => {
        who().place(0, 0, 0)
        who().squash(1)
        who().turn(0)
      },
    }
  })
}

const moonlight: Effect = (shop, strength, play) => {
  const who = shop.customer
  if (strength < 1) {
    return [
      {
        seconds: 1.8,
        start: () => (play('shimmer', 0.5), who().paint(['#dcecff'], 0.9, 1), who().act('talk', 0.7)),
        step: t => who().turn(35 * sin(t * PI * 2)),
      },
    ]
  }
  const dark = min(1, (strength - 1) * 2)
  let lamp: ReturnType<typeof shop.room.lamp> | null = null
  const eyes: ReturnType<typeof shop.room.group>[] = []
  return [
    {
      seconds: 3.4 + dark,
      start: () => {
        play('shimmer')
        lamp = shop.room.lamp({ at: [-1.15, 1.2, -0.75], colour: '#9cc4ff', strength: 0, reach: 6 })
        who().act(dark ? 'startled' : 'pleased', 0.6)
        if (!dark) return
        play('lampsOut')
        // Whoever lives on the shelves looks round to see what is going on.
        for (const [x, y] of [
          [-0.1, 1.55],
          [0.75, 2.27],
          [1.5, 1.52],
          [2.1, 2.98],
          [2.75, 2.25],
          [0.2, 3.0],
          [2.2, 0.45],
        ] as const) {
          const pair = shop.room.group()
          pair.place(x, y, 1.75)
          for (const side of [-0.055, 0.055])
            shop.room.add('ball', { on: pair, colour: '#fff2a0', glow: 1.6, at: [side, 0, 0], size: [0.06, 0.08, 0.03] })
          pair.scale(1, 0, 1)
          eyes.push(pair)
        }
      },
      step: t => {
        const on = ease(min(1, t * 5))
        who().paint(['#dcecff'], 0.2 * on + 0.15 * dark * on)
        lamp?.shine((5 + 9 * dark) * on)
        shop.lamps(1 - 0.97 * dark * on * (t > 0.93 ? (1 - t) / 0.07 : 1))
        eyes.forEach((pair, n) => pair.scale(1, t * 9 > n * 0.5 + 2 && sin(t * 26 + n * 2) > -0.93 ? 1 : 0, 1))
      },
      end: () => {
        lamp?.remove()
        shop.lamps(1)
        for (const pair of eyes) pair.entity.destroy()
        eyes.length = 0
      },
    },
  ]
}

const wobble: Effect = (shop, strength, play) => {
  const who = shop.customer
  const much = max(0, strength - 1)
  const wide = strength < 1 ? 0.05 + 0.08 * strength : 0.2
  return [
    {
      seconds: strength < 1 ? 1.2 : 3 + min(1.5, much),
      start: () => {
        play('boing', min(1, strength), 1)
        who().act(strength < 1 ? 'idle' : 'startled', 0.7)
      },
      step: (t, dt) => {
        const wave = wide * sin(t * PI) ** 0.5
        const beat = t * (strength < 1 ? 1.2 : 3 + much) * PI * 5
        who().squash(1 + wave * sin(beat))
        who().turn(0, 60 * wave * sin(beat * 0.5), 110 * wave * sin(beat * 0.5 + 1))
        if (!much) return
        // The wave goes on out through the shop, and things walk off their shelves.
        const hard = min(1, 0.4 + much * 0.5) * sin(t * PI)
        shop.room.sway(4.5 * hard * sin(beat * 0.4))
        shop.swing(6 * hard * sin(beat * 0.4) * dt)
        shop.loose.forEach((thing, n) =>
          thing.push(
            [5 * hard * sin(beat * 0.4 + thing.where()[0]) * dt, 0, (-2.6 - sin(n)) * hard * dt],
            [0, 0, 6 * hard * sin(beat * 0.4 + n) * dt],
          ),
        )
      },
      end: () => {
        who().squash(1)
        who().turn(0)
        shop.room.sway(0)
      },
    },
  ]
}

const thunder: Effect = (shop, strength, play) => {
  const who = shop.customer
  if (strength < 1) {
    return [
      {
        seconds: 1.2,
        start: () => {
          play('burp')
          who().act('startled')
          shop.puffs.burst({
            at: [-1.15, 1.45, -0.4],
            colour: '#ffe04a',
            count: 1 + Math.round(strength * 4),
            speed: 1.2,
            size: 0.07,
            glow: 1.6,
            weight: 3,
            seconds: 0.7,
          })
        },
        step: t => who().squash(1 + 0.12 * sin(t * PI * 4) * (1 - t)),
        end: () => who().squash(1),
      },
    ]
  }
  const much = strength - 1
  const parts: ReturnType<typeof shop.room.add>[] = []
  let storm: ReturnType<typeof shop.room.group> | null = null
  let flash: ReturnType<typeof shop.room.lamp> | null = null
  let struck = false
  let blown = false
  return [
    {
      seconds: 2.6 + min(1.4, much),
      start: () => {
        play('rumble')
        who().act('shiver')
        storm = shop.room.group()
        for (const [x, y, size] of [
          [0, 0, 0.42],
          [0.25, -0.03, 0.32],
          [-0.26, -0.03, 0.34],
          [0.1, 0.12, 0.3],
          [-0.12, 0.1, 0.28],
        ] as const)
          parts.push(shop.room.add('ball', { on: storm, colour: '#474c86', glow: 0.12, at: [x, y, 0], size: [size, size * 0.8, size] }))
        flash = shop.room.lamp({ at: [-1.15, 2.1, -0.9], colour: '#cdd6ff', strength: 0, reach: 9 })
      },
      step: (t, dt) => {
        const grow = ease(min(1, t * 6)) * (1 + 0.6 * min(1, much)) * (t > 0.9 ? (1 - t) * 10 : 1)
        storm?.place(-1.4, 2.05 + 0.03 * sin(t * 30), -0.05)
        storm?.scale(grow, grow, grow)
        // One flash, and softly: a slow swell of light and never a flicker.
        flash?.shine(40 * max(0, sin((t - 0.3) * PI * 4)) * (t > 0.3 && t < 0.55 ? 1 : 0))
        if (t > 0.36 && !struck) {
          struck = true
          play('clap', min(1, 0.6 + much * 0.4))
          shop.room.shake(0.03 + 0.05 * min(1, much))
          who().act('startled')
        }
        if (!much) return
        // A gust from the storm blows everything loose across the shop.
        const wind = max(0, sin((t - 0.4) * PI * 1.8)) * min(1, 0.5 + much * 0.5)
        if (wind > 0 && !blown) {
          blown = true
          play('gust')
        }
        who().turn(-25 * wind, 0, 28 * wind)
        who().place(-0.9 * wind, 0, 0)
        shop.swing(9 * wind * dt)
        shop.loose.forEach((thing, n) =>
          thing.push(
            [(13 + 4 * sin(n * 3)) * wind * dt, 5 * wind * dt * sin(n * 2 + t * 9), -6 * wind * dt * sin(n) ** 2],
            [0, 5 * wind * dt, -9 * wind * dt],
          ),
        )
        if (wind > 0.2)
          shop.puffs.burst({
            at: [-2.2, 0.6 + 1.6 * ((t * 23) % 1), -0.4],
            colour: '#c8d0e8',
            count: 1,
            speed: 0.4,
            size: 0.09,
            way: [9, 0, 0],
            seconds: 0.7,
            glow: 0.4,
          })
      },
      end: () => {
        storm?.entity.destroy()
        flash?.remove()
        who().turn(0)
        who().place(0, 0, 0)
      },
    },
  ]
}

/** The rainbow moved along by this many colours, with what lies between two of them for the part of one that is left. */
function rainbowAt(along: number): string[] {
  const part = along % 1
  const at = (colour: string, from: number) => Number.parseInt(colour.slice(from, from + 2), 16)
  return RAINBOW.map((_, n) => {
    const [a, b] = [0, 1].map(more => RAINBOW[(n + Math.floor(along) + more) % RAINBOW.length]!) as [string, string]
    return `#${[1, 3, 5]
      .map(from =>
        Math.round(at(a, from) * (1 - part) + at(b, from) * part)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')}`
  })
}

const rainbow: Effect = (shop, strength, play) => {
  const who = shop.customer
  const much = max(0, strength - 1)
  const bands: ReturnType<typeof shop.room.group>[] = []
  return [
    {
      seconds: strength < 1 ? 1.6 : 3.4,
      start: () => {
        play('sparkle', min(1, 0.4 + strength * 0.6))
        who().act(strength < 1 ? 'talk' : 'pleased')
        if (!much) return
        play('gust', 0.4, 1.4)
        // The stripes run on, over the floor and up the walls.
        RAINBOW.forEach((colour, n) => {
          const band = shop.room.group()
          band.place(-1.15, 0, 0)
          shop.room.add('box', {
            on: band,
            colour,
            glow: 0.35,
            solid: 0.72,
            at: [2.4, 0.012 + n * 0.002, -0.9 + n * 0.62],
            size: [4.8, 0.012, 0.62],
          })
          shop.room.add('box', { on: band, colour, glow: 0.35, solid: 0.62, at: [2.4, 0.3 + n * 0.56, 2.26], size: [4.8, 0.56, 0.02] })
          shop.room.add('box', { on: band, colour, glow: 0.35, solid: 0.62, at: [-1.2, 0.3 + n * 0.56, 2.26], size: [2.6, 0.56, 0.02] })
          bands.push(band)
        })
      },
      step: t => {
        who().paint(rainbowAt(strength < 1 ? 0 : t * 5), 0.5, strength < 1 ? max(1, Math.round(strength * 6)) : undefined)
        const out = ease(min(1, t * 3)) * (0.35 + 0.65 * min(1, much))
        bands.forEach((band, n) => band.scale(max(0.001, out * min(1, max(0, t * 9 - n * 0.4))), 1, 1))
        who().turn(360 * ease(max(0, min(1, t * 1.8 - 0.5))) * min(1, strength))
      },
      end: () => {
        for (const band of bands) band.entity.destroy()
        who().turn(0)
      },
    },
  ]
}

const feathers: Effect = (shop, strength, play) => {
  const who = shop.customer
  const colour = THING_COLOURS.feathers
  if (strength < 1) {
    const many = max(1, Math.round(strength * 4))
    const falling: ReturnType<typeof shop.room.add>[] = []
    return [
      {
        seconds: 2.4,
        start: () => {
          play('flutter', 0.5)
          who().act('idle')
          for (let n = 0; n < many; n += 1) falling.push(shop.room.add('ball', { colour: '#ffd9c4', glow: 0.5, size: [0.13, 0.4, 0.03] }))
        },
        step: t =>
          falling.forEach((one, n) => {
            const down = min(1, t * 1.2 - n * 0.06)
            one.visible(down > 0)
            one.place(-1.15 + 0.35 * sin(down * 9 + n * 2), 2.6 - 2.5 * down, -0.55)
            one.turn(0, 0, 90 + 55 * sin(down * 9 + n * 2 + 1.5))
          }),
        end: () => {
          for (const one of falling) one.entity.destroy()
        },
      },
    ]
  }
  // A coat of feathers that grows out of them; when it is too much, a ball of feathers with feet, which rolls away.
  const much = min(1, strength - 1)
  let coat: ReturnType<typeof shop.room.group> | null = null
  const grow: Act = {
    seconds: 1,
    start: () => {
      play('pomf')
      who().act('startled')
      coat = shop.room.group(who().middle)
      const many = 72
      for (let n = 0; n < many; n += 1) {
        const up = 1 - (2 * (n + 0.5)) / many
        const round = n * 2.39996
        const across = Math.sqrt(1 - up * up)
        const quill = shop.room.group(coat)
        quill.place(Math.cos(round) * across * 0.42, up * 0.5, sin(round) * across * 0.42)
        quill.turn((Math.atan2(Math.cos(round) * across, sin(round) * across) * 180) / PI, (Math.acos(up) * 180) / PI + 25) // lying back, as on a bird
        shop.room.add('ball', {
          on: quill,
          colour: ['#ff9d8a', '#ffc98f', '#fff0dc'][n % 3]!,
          glow: 0.3,
          at: [0, 0.06, 0.1],
          size: [0.26, 0.4, 0.07],
        })
      }
      shop.puffs.burst({
        at: [-1.15, 0.9, -0.2],
        colour,
        count: 22,
        speed: 2.6,
        size: 0.12,
        seconds: 1.4,
        weight: 0.6,
        glow: 0.3,
        shape: 'cone',
      })
    },
    step: t => {
      const size = (1 + 0.45 * much) * ease(min(1, t * 3)) * (1 + 0.12 * Math.exp(-t * 6) * sin(t * 40))
      coat?.scale(size, size, size)
    },
  }
  const shed: Act = {
    seconds: 1,
    start: () => {
      coat?.entity.destroy()
      shop.puffs.burst({
        at: [-1.15, 0.9, -0.2],
        colour,
        count: 40,
        speed: 3,
        size: 0.13,
        seconds: 1.8,
        weight: 0.8,
        glow: 0.3,
        shape: 'cone',
      })
      play('pomf', 0.7, 1.3)
    },
  }
  if (!much) return [grow, { seconds: 1.6, start: () => who().act('pleased'), step: t => who().turn(360 * ease(t)) }, shed]
  let hit = false
  return [
    grow,
    {
      seconds: 2.8,
      start: () => play('roll'),
      step: t => {
        const along = t < 0.5 ? ease(t * 2) : 1 - ease(t * 2 - 1)
        who().place(4.2 * along, 0.02, -1.05 * min(1, along * 6))
        who().turn(0, 0, -720 * along)
        if (t < 0.46 || hit) return
        hit = true
        play('crash', 0.8)
        shop.room.shake(0.07)
        shop.swing(1.6)
        shop.loose.forEach((thing, n) =>
          thing.push([-0.5 * sin(n) ** 2, 1.6 + sin(n * 3), -0.9 * sin(n * 2) ** 2], [sin(n) * 4, 0, sin(n * 2) * 4]),
        )
      },
      end: () => {
        who().place(0, 0, 0)
        who().turn(0)
      },
    },
    shed,
  ]
}

const echo: Effect = (shop, strength, play) => {
  const who = shop.customer
  if (strength < 1) {
    return [0, 1].map(n => ({
      seconds: 0.8,
      start: () => (play('hello', 1 - n * 0.55), who().act('startled')),
      step: (t: number) => who().squash(1 + 0.06 * (1 - n * 0.6) * sin(t * PI)),
    }))
  }
  if (strength === 1) {
    // A second one steps out and does everything a beat later.
    let copy: ReturnType<Shop['another']> | null = null
    const move = (t: number) => 0.22 * Math.abs(sin(t * PI * 4))
    return [
      {
        seconds: 3.6,
        start: () => {
          play('hello')
          copy = shop.another()
          copy.paint(['#c79bff'], 0.35)
          copy.act('pleased')
          who().act('pleased')
        },
        step: (t, dt) => {
          const out = ease(min(1, t * 5)) * (1 - ease(max(0, t * 5 - 4)))
          who().place(-0.42 * out, move(t), 0)
          copy?.place(0.42 * out, move(max(0, t - 0.06)), 0.15)
          copy?.step(dt)
        },
        end: () => {
          copy?.remove()
          who().place(0, 0, 0)
        },
      },
    ]
  }
  const many = min(9, 3 + Math.round((strength - 1) * 5))
  let out = 0
  return [
    {
      seconds: 1.6 + many * 0.28,
      start: () => who().act('startled'),
      step: (t, dt) => {
        if (out < many && t > (out + 0.3) / (many + 3)) {
          play('hello', 0.8, 1.2 + 0.09 * out)
          who().squash(0.8)
          shop.spill(out)
          out += 1
        }
        who().squash(1 - 0.2 * Math.exp(-((t * (many + 3)) % 1) * 5))
        shop.stepSpilt(dt)
      },
      end: () => {
        shop.mopUp()
        who().squash(1)
      },
    },
  ]
}

const EFFECTS: Record<Thing, Effect> = { giggles, moonlight, wobble, thunder, rainbow, cloud, feathers, echo }

/** Too hot: it goes off early, and the customer goes up on a jet of steam and dents the ceiling. */
export function boil(shop: Shop, play: Play): Act[] {
  const who = shop.customer
  let bumped = false
  return [
    {
      seconds: 1.5,
      start: () => (play('steam'), who().act('startled')),
      step: t => {
        const up = t < 0.3 ? 1 - (1 - t / 0.3) ** 2 : t < 0.65 ? 1 : 1 - ((t - 0.65) / 0.35) ** 2
        who().place(0, FLOOR_TO_CEILING * 0.98 * up, 0)
        if (t < 0.7)
          shop.puffs.burst({
            at: [-1.15, FLOOR_TO_CEILING * up, -0.1],
            colour: '#ffffff',
            count: 2,
            speed: 0.7,
            size: 0.26,
            way: [0, -2.5, 0],
            seconds: 0.6,
            glow: 0.3,
          })
        if (t < 0.28 || bumped) return
        bumped = true
        play('thud')
        shop.room.shake(0.06)
        shop.swing(1.2)
      },
      end: () => who().place(0, 0, 0),
    },
  ]
}

/** Too cold: all of it happens slowly, to somebody blue and shivering. */
export function chilled(shop: Shop, show: readonly Act[], play: Play): Act[] {
  const who = shop.customer
  return [
    {
      seconds: 1.1,
      start: () => {
        play('freeze')
        who().act('shiver')
        who().paint(['#a9d8f5', '#7fb9e6'], 0.15)
        shop.puffs.burst({
          at: [-1.15, 1, -0.3],
          colour: '#e8f6ff',
          count: 26,
          speed: 1.4,
          size: 0.07,
          weight: 1.5,
          seconds: 1.4,
          glow: 0.8,
          shape: 'box',
        })
      },
      end: () => shop.room.pace(0.45),
    },
    ...show,
    { seconds: 0.2, end: () => shop.room.pace(1) },
  ]
}

/** The potion flies out of the jug and over the customer. */
export function foomp(shop: Shop, things: readonly Thing[], play: Play): Act[] {
  const colours = things.map(thing => THING_COLOURS[thing])
  return [
    {
      seconds: 0.35,
      start: () => play('lever'),
      step: t => shop.lever(ease(t)),
    },
    {
      seconds: 0.55,
      start: () => {
        play('foomp')
        shop.room.shake(0.03)
        for (const colour of colours)
          shop.puffs.burst({
            at: [0.72, 1.7, -0.1],
            colour,
            count: 26,
            speed: 0.6,
            size: 0.22,
            way: [-6.2, 3.4, 0],
            weight: 7,
            seconds: 0.8,
          })
      },
    },
    {
      seconds: 0.5,
      start: () => {
        for (const colour of colours) shop.puffs.burst({ at: [-1.15, HEAD, -0.2], colour, count: 30, speed: 2.6, size: 0.26, seconds: 0.8 })
        shop.customer().act('startled')
      },
      step: t => {
        shop.lever(1 - ease(t))
        shop.customer().squash(1 - 0.2 * sin(t * PI))
      },
      end: () => {
        shop.lever(0)
        shop.customer().squash(1)
      },
    },
  ]
}

export function reaction(shop: Shop, served: readonly { thing: Thing; strength: number }[], play: Play): Act[] {
  return served.flatMap(({ thing, strength }) => EFFECTS[thing](shop, strength, play))
}

/** Exactly right gets a finish that nothing else gets. */
export function finish(shop: Shop, play: Play): Act[] {
  return [
    {
      seconds: 1.7,
      start: () => {
        play('bell')
        shop.customer().act('pleased')
        for (const [n, colour] of ['#ffd34d', '#ff6b8b', '#6fd3ff', '#8be06a'].entries())
          shop.puffs.burst({
            at: [-1.75 + n * 0.4, 1.9, -0.3],
            colour,
            count: 9,
            speed: 2.4,
            size: 0.07,
            weight: 4,
            seconds: 1.5,
            glow: 1,
            shape: 'box',
          })
      },
      step: t => shop.customer().place(0, Math.abs(sin(t * PI * 3)) * 0.12 * (1 - t), 0),
    },
  ]
}

export function arrive(shop: Shop, play: Play): Act[] {
  return [
    {
      seconds: 1.5,
      start: () => {
        play('door')
        shop.customer().act('walk', 1.6)
        shop.customer().turn(-90) // facing the way they go: in from the left
      },
      step: t => shop.customer().place(-2.6 * (1 - t), 0, 0.3 * (1 - t)),
    },
    {
      seconds: 0.3,
      start: () => shop.customer().act('talk'),
      step: t => shop.customer().turn(-90 * (1 - ease(t))),
      end: () => {
        shop.customer().place(0, 0, 0)
        shop.customer().turn(0)
      },
    },
  ]
}

export function leave(shop: Shop): Act[] {
  return [
    { seconds: 0.25, start: () => shop.customer().act('walk', 1.8), step: t => shop.customer().turn(90 * ease(t)) },
    { seconds: 1, step: t => shop.customer().place(-2.8 * t, 0, 0) },
  ]
}
