// What a game acts out: a few acts, one after another, each worked out from how far through it is, so that skipping one leaves
// everything where it would have ended up and nothing has to be tidied away by hand.
export type Act = {
  readonly seconds: number
  readonly start?: () => void
  /** `t` goes from 0 to 1. */
  readonly step?: (t: number, dt: number) => void
  /** Also when it is skipped. */
  readonly end?: () => void
}

export type Acts = {
  /** Acts these out in place of any others, then does `then`. */
  readonly play: (acts: readonly Act[], then: () => void) => void
  readonly step: (dt: number) => void
  /** Ends each act as if it had been watched. */
  readonly skip: () => void
  /** Ends them, but nothing comes of it: for when what they were about is gone. */
  readonly cut: () => void
  readonly busy: () => boolean
}

export function createActs(): Acts {
  let acts: Act[] = []
  let time = 0
  const finish = (left: Act[]) => {
    acts = []
    left.forEach((one, n) => {
      if (n > 0) one.start?.()
      one.step?.(1, 0)
      one.end?.()
    })
  }
  return {
    play: (next, then) => {
      acts = [...next, { seconds: 0, end: then }]
      time = 0
      acts[0]!.start?.()
    },
    step: dt => {
      const now = acts[0]
      if (!now) return
      time += dt
      now.step?.(Math.min(1, time / now.seconds), dt)
      if (time < now.seconds) return
      const rest = acts.slice(1)
      acts = rest
      time = 0
      now.end?.()
      if (acts === rest) rest[0]?.start?.() // unless the end of that one began something else
    },
    skip: () => finish(acts),
    cut: () => finish(acts.slice(0, -1)),
    busy: () => acts.length > 0,
  }
}
