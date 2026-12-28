// What a player has done in a game told in chapters, and what that opens. No screen and no storage here.

/** Each chapter brings in one new thing. The game has its picture. */
export type Chapter = {
  readonly id: string
  readonly title: string
  /** A hint at the new thing, which does not say how it works. */
  readonly hint: string
}

/** A level made by hand, in its chapter. The bonus ones are extra: offered once the next chapter is open. */
export type ChapterLevel = { readonly id: string; readonly name: string; readonly chapter?: string; readonly bonus?: boolean }

/** What is kept for a player. Everything is by id, so levels can be added or put in another order. */
export type Kept = {
  /** The levels done. */
  readonly done: readonly string[]
  /** The chapters a grown-up opened early. */
  readonly opened: readonly string[]
  /** The chapter last played. */
  readonly last?: string
}

export const NOTHING: Kept = { done: [], opened: [] }

/** The share of a chapter's levels, not counting the bonus ones, that opens the next. */
const MOST = 0.6

export type Standing<L extends ChapterLevel = ChapterLevel> = {
  readonly main: readonly L[]
  readonly bonus: readonly L[]
  readonly open: boolean
  /** How many more of its levels open the next chapter: 0 once they are done. */
  readonly left: number
}

/** Where a player stands in every chapter. */
export function standings<L extends ChapterLevel>(chapters: readonly Chapter[], levels: readonly L[], kept: Kept): Standing<L>[] {
  let open = true // the first is
  return chapters.map(({ id }) => {
    const own = levels.filter(level => level.chapter === id)
    const main = own.filter(level => !level.bonus)
    const done = main.filter(level => kept.done.includes(level.id)).length
    const left = Math.max(0, Math.ceil(main.length * MOST) - done)
    const here = { main, bonus: own.filter(level => level.bonus), open: open || kept.opened.includes(id) || done > 0, left }
    open = left === 0
    return here
  })
}

/** The chapter to go on with: the one last played, or the next once that has opened it. */
export function current(chapters: readonly Chapter[], standing: readonly Standing[], kept: Kept): number {
  const last = Math.max(
    0,
    chapters.findIndex(({ id }) => id === kept.last),
  )
  return standing[last]!.left === 0 && last + 1 < chapters.length ? last + 1 : last
}

/** The levels of a chapter to play in a row. Its bonus ones are among them only for someone who picked one, or has done the
 * rest. */
export function levelsFrom<L extends ChapterLevel>({ main, bonus }: Standing<L>, done: readonly string[], from?: string): readonly L[] {
  const extra = bonus.some(({ id }) => id === from) || main.every(({ id }) => done.includes(id))
  return extra ? [...main, ...bonus] : main
}
