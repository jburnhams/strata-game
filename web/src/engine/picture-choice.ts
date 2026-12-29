// How sharp and how often this browser is asked to draw, chosen in Settings. A big screen is many times the work of a
// small one, and a graphics card that cannot keep up with it can leave the picture black.

const KEY = 'strata-game.picture'

export const HEIGHTS = [0, 2160, 1440, 1080, 720] as const
export const RATES = [0, 60, 30] as const

/** 0 is left to the game. */
export type PictureChoice = { readonly height: number; readonly fps: number }

export function pictureChoice(): PictureChoice {
  let kept: Partial<PictureChoice> = {}
  try {
    kept = (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as Partial<PictureChoice>
  } catch {
    // Storage is blocked or holds something else: left to the game.
  }
  const of = (value: unknown, known: readonly number[]) => (known.includes(value as number) ? (value as number) : 0)
  return { height: of(kept.height, HEIGHTS), fps: of(kept.fps, RATES) }
}

export function choosePicture(choice: PictureChoice): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(choice))
  } catch {
    // Storage is blocked: the choice lasts no longer than the page that made it.
  }
}
