// Forgiving sentence parser for The Silly Theatre.
// Never rejects a silly or incomplete tile row with a dry syntax error — turns whatever tiles exist into playable clauses.
import { wordById, type WordDef } from './vocab'

export type ConnectorId = 'and' | 'but' | 'because' | 'when' | 'if'
export type EndingMark = '.' | '!' | '?' | 'none'

export type NounSpec = {
  readonly word: WordDef
  readonly size?: 'big' | 'tiny'
  readonly mood?: 'happy' | 'sad' | 'angry' | 'surprised'
  readonly colour?: 'red' | 'blue'
}

export type Clause = {
  readonly subject: NounSpec
  readonly verb?: WordDef
  readonly object?: NounSpec
  readonly mood?: 'happy' | 'sad' | 'angry' | 'surprised'
  readonly adverb?: 'slowly' | 'quickly' | 'loudly' | 'quietly'
  readonly rainCondition?: boolean
  readonly via?: ConnectorId
}

export type Script = {
  readonly clauses: readonly Clause[]
  readonly connector: ConnectorId | null
  readonly ending: EndingMark
  readonly raw: readonly string[]
}

function parseClause(tokens: readonly WordDef[]): Clause | null {
  if (tokens.some(t => t.id === 'it-rains') && !tokens.some(t => t.kind === 'actor')) {
    return {
      subject: { word: wordById('duck')! },
      rainCondition: true,
    }
  }
  let subject: NounSpec | null = null
  let object: NounSpec | null = null
  let verb: WordDef | undefined
  let mood: Clause['mood']
  let adverb: Clause['adverb']
  let pendingSize: NounSpec['size']
  let pendingMood: NounSpec['mood']
  let pendingColour: NounSpec['colour']
  let seenVerbOrIs = false

  const applyPending = (word: WordDef): NounSpec => {
    const spec: NounSpec = {
      word,
      ...(pendingSize ? { size: pendingSize } : {}),
      ...(pendingMood ? { mood: pendingMood } : {}),
      ...(pendingColour ? { colour: pendingColour } : {}),
    }
    pendingSize = undefined
    pendingMood = undefined
    pendingColour = undefined
    return spec
  }

  for (const token of tokens) {
    if (token.kind === 'structure') {
      if (token.id === 'is') seenVerbOrIs = true
      continue
    }
    if (token.kind === 'adjective') {
      if (token.size) pendingSize = token.size
      if (token.colour) pendingColour = token.colour
      if (token.mood) {
        if (seenVerbOrIs) mood = token.mood
        else pendingMood = token.mood
      }
      continue
    }
    if (token.kind === 'adverb') {
      adverb = token.id as Clause['adverb']
      continue
    }
    if (token.kind === 'verb') {
      verb = token
      seenVerbOrIs = true
      continue
    }
    if (token.kind === 'actor') {
      if (!subject) subject = applyPending(token)
      else object = applyPending(token)
      continue
    }
    object = applyPending(token)
  }

  if (!subject) {
    const fallbackActor = wordById('bear')!
    if (!verb && !object && !mood && !pendingMood && !pendingSize && !pendingColour) return null
    subject = { word: fallbackActor }
  }
  const finalMood = mood ?? pendingMood ?? subject.mood
  const finalSize = subject.size ?? (pendingSize && !object ? pendingSize : undefined)
  const finalColour = subject.colour ?? (pendingColour && !object ? pendingColour : undefined)
  const resolvedSubject: NounSpec = {
    word: subject.word,
    ...(finalSize ? { size: finalSize } : {}),
    ...(finalColour ? { colour: finalColour } : {}),
    ...(subject.mood ? { mood: subject.mood } : {}),
  }
  return {
    subject: resolvedSubject,
    ...(verb ? { verb } : {}),
    ...(object ? { object } : {}),
    ...(finalMood ? { mood: finalMood } : {}),
    ...(adverb ? { adverb } : {}),
  }
}

export function parseScript(ids: readonly string[]): Script {
  const words = ids.map(wordById).filter((w): w is WordDef => w !== undefined)
  const last = words.at(-1)
  const ending: EndingMark = last?.kind === 'punctuation' ? (last.id as '.' | '!' | '?') : 'none'
  const body = ending === 'none' ? words : words.slice(0, -1)

  let firstConnector: ConnectorId | null = null
  const groups: { words: WordDef[]; via?: ConnectorId }[] = [{ words: [] }]
  for (const w of body) {
    if (w.kind === 'punctuation') continue
    if (w.kind === 'connector') {
      const id = w.id as ConnectorId
      if (firstConnector === null) firstConnector = id
      groups.push({ words: [], via: id })
    } else {
      groups.at(-1)!.words.push(w)
    }
  }

  const clauses: Clause[] = []
  for (const group of groups) {
    const parsed = parseClause(group.words)
    if (parsed) clauses.push(group.via ? { ...parsed, via: group.via } : parsed)
  }
  return { clauses, connector: firstConnector, ending, raw: ids }
}
