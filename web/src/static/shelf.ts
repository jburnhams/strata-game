// The games on the static edition's shelf, with the unfinished ones marked. Apart from `games.ts`, so the shelf does not pull in the games' code.
export const SHELF = [
  { slug: 'post-island', title: 'Post Island', draft: false, summary: 'Lay out cards to send a robot postie to the right door.' },
  {
    slug: 'treasure-maze',
    title: 'The Treasure Maze',
    draft: true,
    summary: 'Look at the maze, then find your way to the treasure.',
  },
  {
    slug: 'potion-shop',
    title: 'The Potion Shop',
    draft: true,
    summary: 'Mix each customer just the potion they ask for.',
  },
  {
    slug: 'silly-theatre',
    title: 'The Silly Theatre',
    draft: true,
    summary: 'Make a silly sentence, and watch it happen on the stage.',
  },
] as const
