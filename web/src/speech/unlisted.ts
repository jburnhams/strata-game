// What a game says that it has no clip for, which the browser's voice would cover without anyone noticing. The tests fail
// on any (`tests/utils/setup.ts`), and publishing runs them.

/** As `game: line`. */
export const unlisted = new Set<string>()

/** `split` (or the whole text), noting each chunk that is in neither list. */
export const listening = (
  game: string,
  lines: readonly string[],
  parts: readonly string[] = [],
  split: (text: string) => string[] = text => [text],
) => {
  const listed = new Set([...lines, ...parts].map(line => line.trim()))
  return (text: string) => {
    const chunks = split(text)
    for (const chunk of chunks) if (chunk.trim() && !listed.has(chunk.trim())) unlisted.add(`${game}: ${chunk.trim()}`)
    return chunks
  }
}
