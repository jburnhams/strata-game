// Time a game can run backwards. A story is a sequence of clips, each a pure function of how far through it is, so any
// moment can be shown directly: rewinding is sampling an earlier time, not undoing what happened.

export type SequenceClip<Pose> = {
  readonly seconds: number
  /** The pose at `progress`, 0 to 1. Must depend on nothing else. */
  readonly pose: (progress: number) => Pose
}

export type Sequence<Pose> = {
  readonly duration: number
  /** When each clip starts, in seconds. */
  readonly starts: readonly number[]
  readonly clipAt: (time: number) => number
  readonly sample: (time: number) => Pose
}

/** Lays clips end to end. A time outside the sequence shows its first or last moment. */
export function sequence<Pose>(clips: readonly SequenceClip<Pose>[]): Sequence<Pose> {
  if (clips.length === 0) throw new Error('A sequence needs at least one clip.')
  const starts: number[] = []
  let duration = 0
  for (const clip of clips) {
    if (!(clip.seconds > 0)) throw new Error('A clip must last longer than 0 seconds.')
    starts.push(duration)
    duration += clip.seconds
  }
  const clipAt = (time: number) =>
    Math.max(
      0,
      starts.findLastIndex(start => start <= time),
    )
  return {
    duration,
    starts,
    clipAt,
    sample: time => {
      const index = clipAt(time)
      const clip = clips[index]!
      return clip.pose(Math.min(1, Math.max(0, (time - starts[index]!) / clip.seconds)))
    },
  }
}

export type Playhead = {
  readonly time: number
  readonly playing: boolean
  readonly play: () => void
  readonly pause: () => void
  /** Moves to a time and stays there. */
  readonly seek: (time: number) => void
  /** Moves on by a frame. Answers true when this frame reached the end. */
  readonly tick: (dt: number) => boolean
}

/** Where we are in a sequence of `duration` seconds. */
export function createPlayhead(duration: number): Playhead {
  let time = 0
  let playing = false
  return {
    get time() {
      return time
    },
    get playing() {
      return playing
    },
    play: () => {
      if (time >= duration) time = 0
      playing = true
    },
    pause: () => {
      playing = false
    },
    seek: to => {
      playing = false
      time = Math.min(duration, Math.max(0, to))
    },
    tick: dt => {
      if (!playing) return false
      time = Math.min(duration, time + dt)
      if (time < duration) return false
      playing = false
      return true
    },
  }
}
