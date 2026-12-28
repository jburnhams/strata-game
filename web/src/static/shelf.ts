// The games on the static edition's shelf. Apart from `games.ts`, so the shelf does not pull in the games' code.
export const SHELF = [
  { slug: 'post-island', title: 'Post Island', summary: 'Lay out cards to send a robot postie to the right door.' },
  {
    slug: 'treasure-maze',
    title: 'The Treasure Maze',
    summary: 'Look at the maze, then find your way to the treasure.',
  },
] as const
