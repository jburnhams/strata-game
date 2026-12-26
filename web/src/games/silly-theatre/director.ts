// Pure, deterministic stage director for The Silly Theatre.
// Turns a parsed sentence + live Taxonomy world facts/colouring + Etch metadata into a rewindable `Sequence<StagePose>`.
import { sequence, type Sequence, type SequenceClip } from '../../engine'
import { formatMass, formatSize, type WorldConcept } from '../world'
import type { ColouringInfo, PictureMetaSummary, TheatreAssets, TheatreSoundName } from './assets'
import type { Clause, Script } from './parser'
import type { VerbTense } from './vocab'

export type Mood = 'neutral' | 'happy' | 'sad' | 'angry' | 'surprised' | 'sleep'

export type AttachedProp = {
  readonly concept: string
  readonly colour?: 'red' | 'blue'
  readonly slot: 'head' | 'eyes' | 'hands' | 'silly'
  readonly tilt: number
  readonly scale?: number
}

export type StageProp = {
  readonly concept: string
  readonly colour?: 'red' | 'blue'
  readonly x: number
  readonly y: number
  readonly scale: number
  readonly scaleY: number
  readonly rotate: number
  readonly opacity: number
  readonly broken: boolean
}

export type StageActor = {
  readonly key: string
  readonly concept: string
  readonly label: string
  readonly x: number
  readonly y: number
  readonly scale: number
  readonly rotate: number
  readonly squashY: number
  readonly mood: Mood
  readonly colour?: 'red' | 'blue'
  readonly tint: 'red' | 'blue' | null
  readonly sillyMark: 'none' | 'splat' | 'spark' | 'clank' | 'notes' | 'stop' | 'question'
  readonly attached: AttachedProp | null
  readonly prop: StageProp | null
}

export type StagePose = {
  readonly curtain: number
  readonly spotlight: boolean
  readonly rain: boolean
  readonly sepia: boolean
  readonly shakeX: number
  readonly actors: readonly StageActor[]
  readonly caption: string
}

export type Performance = {
  readonly story: Sequence<StagePose>
  readonly endless: boolean
  readonly outcomes: readonly string[]
  readonly notes: readonly string[]
  readonly factsUsed: readonly string[]
  readonly metaByName: Readonly<Record<string, PictureMetaSummary>>
}

const FLOOR_Y = 368

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const ease = (t: number) => t * t * (3 - 2 * t)
const arc = (t: number) => Math.sin(Math.PI * t)

function findConcept(world: readonly WorldConcept[], name: string): WorldConcept | undefined {
  return world.find(c => c.name.toLowerCase() === name.toLowerCase())
}

function sizeToScale(sizeM: number | null | undefined, mod?: 'big' | 'tiny'): number {
  const base = sizeM ? clamp(0.76 + Math.log10(Math.max(0.05, sizeM) * 10 + 1) * 0.28, 0.72, 1.38) : 1
  if (mod === 'big') return clamp(base * 1.28, 0.9, 1.62)
  if (mod === 'tiny') return clamp(base * 0.62, 0.45, 0.92)
  return base
}

function vocalSound(conceptName: string): TheatreSoundName | null {
  const map: Record<string, TheatreSoundName> = {
    bear: 'bear_growl',
    frog: 'frog_croak',
    duck: 'duck_quack',
    cat: 'cat_meow',
    elephant: 'elephant_call',
    pirate: 'pirate_laugh',
    queen: 'queen_sing',
    robot: 'robot_beep',
  }
  return map[conceptName] ?? null
}

function canRepaint(
  concept: WorldConcept | undefined,
  meta: PictureMetaSummary | undefined,
  colouring: ColouringInfo | undefined,
): boolean {
  if (colouring) return colouring.any_colour && Boolean(meta?.hasParts)
  return Boolean(meta?.hasParts) && concept?.category !== 'animals' && concept?.category !== 'food'
}

type Plan = {
  readonly clause: Clause
  readonly baseX: number
  readonly actor: StageActor
  readonly duration: number
  readonly cues: readonly { readonly at: number; readonly name: TheatreSoundName }[]
  readonly note: string
  readonly outcomes: readonly string[]
  readonly facts: readonly string[]
  readonly poseAt: (t: number) => StageActor
}

function buildPlan(clause: Clause, idx: number, total: number, assets: TheatreAssets, rain: boolean, tense: VerbTense): Plan {
  const actorName = clause.subject.word.concept ?? clause.subject.word.id
  const actorConcept = findConcept(assets.world, actorName)
  const actorWorld = actorConcept?.world
  const actorMeta = assets.metaByName[actorName]
  const actorCol = actorConcept && actorConcept.id > 0 ? assets.colouringById[actorConcept.id] : undefined

  const baseX = total === 1 ? 400 : total === 2 ? (idx === 0 ? 255 : 545) : 185 + (idx * 430) / (total - 1)
  const scale = sizeToScale(actorWorld?.size_m, clause.subject.size)
  const outcomes: string[] = []
  const facts: string[] = []
  const cues: { at: number; name: TheatreSoundName }[] = []

  if (actorWorld) {
    facts.push(`${actorName}: ${formatSize(actorWorld)}, ${formatMass(actorWorld.mass_kg)}`)
  }

  let tint: 'red' | 'blue' | null = null
  let actorColour: 'red' | 'blue' | undefined
  if (clause.subject.colour) {
    if (!canRepaint(actorConcept, actorMeta, actorCol)) {
      tint = clause.subject.colour
      outcomes.push('silly-paint')
      facts.push(`${actorName}: natural colour (${clause.subject.colour} is silly!)`)
    } else {
      actorColour = clause.subject.colour
    }
  }

  const mood: Mood = clause.verb?.id === 'sleep' ? 'sleep' : (clause.mood ?? 'neutral')
  const adverb = clause.adverb
  const speed = adverb === 'slowly' ? 1.65 : adverb === 'quickly' ? 0.55 : 1
  const amp = adverb === 'loudly' ? 1.35 : adverb === 'quietly' ? 0.6 : 1
  const duration = 1.6 * speed

  const objWord = clause.object?.word
  const objName = objWord?.concept ?? objWord?.id
  const objConcept = objName ? findConcept(assets.world, objName) : undefined
  const objWorld = objConcept?.world
  const objMeta = objName ? assets.metaByName[objName] : undefined
  const objCol = objConcept && objConcept.id > 0 ? assets.colouringById[objConcept.id] : undefined
  const objColour = clause.object?.colour
  const objSizeScale = clause.object?.size === 'big' ? 1.32 : clause.object?.size === 'tiny' ? 0.68 : 1
  const repaintable = Boolean(objColour && canRepaint(objConcept, objMeta, objCol))

  if (objName && objWorld) {
    const aff = objWorld.affordances.length > 0 ? objWorld.affordances.join(', ') : 'none'
    facts.push(`${objName}: ${formatMass(objWorld.mass_kg)}, ${aff}`)
    if (objColour) {
      facts.push(repaintable ? `${objName}: repainted ${objColour} by Etch` : `${objName}: keeps natural colour`)
    }
  }

  const verbId = clause.verb?.id
  let attached: AttachedProp | null = null
  let prop: StageProp | null = null
  let sillyMark: StageActor['sillyMark'] = 'none'
  let note = `${clause.subject.word.label} takes the stage.`

  if (mood === 'sad') note = `${clause.subject.word.label} looks very sad.`
  if (mood === 'angry') note = `${clause.subject.word.label} looks cross!`
  if (mood === 'happy') note = `${clause.subject.word.label} beams happily.`
  if (mood === 'surprised') note = `${clause.subject.word.label} gasps in surprise!`

  if (verbId === 'wear' && objName) {
    const wearable = Boolean(objWorld?.affordances.includes('wearable'))
    const slot = objWorld?.wear_slot
    if (objName === 'umbrella') {
      attached = { concept: objName, ...(objColour ? { colour: objColour } : {}), slot: 'hands', tilt: 0, scale: objSizeScale }
      cues.push({ at: 0.15, name: 'umbrella_open' })
      note = rain
        ? `${clause.subject.word.label} stays dry under the umbrella!`
        : `${clause.subject.word.label} holds the umbrella up ready.`
      if (rain) outcomes.push('dry')
    } else if (wearable && (slot === 'head' || slot === 'eyes')) {
      attached = { concept: objName, ...(objColour ? { colour: objColour } : {}), slot, tilt: 0, scale: objSizeScale }
      note = `${clause.subject.word.label} wears the ${objColour ? `${objColour} ` : ''}${objWord!.label}.`
    } else {
      attached = { concept: objName, ...(objColour ? { colour: objColour } : {}), slot: 'silly', tilt: 18, scale: objSizeScale }
      sillyMark = objWorld?.affordances.includes('edible') ? 'splat' : 'none'
      cues.push({ at: 0.35, name: objWorld?.affordances.includes('edible') ? 'squish' : 'robot_thud' })
      outcomes.push('silly-hat')
      note = `Silly! A ${objWord!.label} is not a hat!`
    }
  } else if (verbId === 'eat' && objName) {
    const actorCanEat = Boolean(actorWorld?.actions?.includes('eat'))
    const edible = Boolean(objWorld?.affordances.includes('edible'))
    prop = {
      concept: objName,
      ...(objColour ? { colour: objColour } : {}),
      x: baseX + 68,
      y: FLOOR_Y - 24,
      scale: 0.75 * objSizeScale,
      scaleY: 1,
      rotate: 0,
      opacity: 1,
      broken: false,
    }
    if (!actorCanEat) {
      sillyMark = 'spark'
      outcomes.push('cannot-eat')
      cues.push({ at: 0.3, name: 'robot_beep' })
      note = `Oops! A ${clause.subject.word.label} cannot eat!`
    } else if (!edible) {
      sillyMark = 'clank'
      outcomes.push('cannot-eat')
      cues.push({ at: 0.3, name: 'robot_thud' })
      note = `Clank! You cannot eat a ${objWord!.label}!`
    } else {
      cues.push({ at: 0.35, name: 'chew' })
      note = `Yum! ${clause.subject.word.label} munches the ${objWord!.label}.`
    }
  } else if ((verbId === 'sit' || verbId === 'ride') && objName) {
    const actorMass = actorWorld?.mass_kg ?? 10
    const heavy = actorMass >= 200
    prop = {
      concept: objName,
      ...(objColour ? { colour: objColour } : {}),
      x: baseX,
      y: FLOOR_Y,
      scale: (verbId === 'ride' ? 1.15 : 0.95) * objSizeScale,
      scaleY: 1,
      rotate: 0,
      opacity: 1,
      broken: false,
    }
    if (heavy) {
      outcomes.push('squash')
      cues.push({ at: 0.45, name: 'break' })
      note = `CRASH! ${formatMass(actorMass)} squashed the ${objWord!.label}!`
    } else {
      outcomes.push('comfy-seat')
      if (verbId === 'ride' && objName === 'bicycle') cues.push({ at: 0.3, name: 'bell' })
      note = `${clause.subject.word.label} ${verbId === 'ride' ? 'rides' : 'sits on'} the ${objWord!.label}.`
    }
  } else if (verbId === 'drop' && objName) {
    const mass = objWorld?.mass_kg
    const floats = mass !== null && mass !== undefined && mass <= 0.02
    prop = {
      concept: objName,
      ...(objColour ? { colour: objColour } : {}),
      x: baseX + 58,
      y: FLOOR_Y - 125,
      scale: 0.8 * objSizeScale,
      scaleY: 1,
      rotate: 0,
      opacity: 1,
      broken: false,
    }
    if (floats) {
      outcomes.push('float')
      cues.push({ at: 0.3, name: 'pop' })
      note = `Wheee! Only ${formatMass(mass)}, so the ${objWord!.label} floats up!`
    } else {
      cues.push({ at: 0.55, name: objName === 'shortcake' ? 'squish' : objName === 'drum' ? 'drum' : 'robot_thud' })
      if (objName === 'shortcake') sillyMark = 'splat'
      note = `Plop! ${clause.subject.word.label} drops the ${objWord!.label}.`
    }
  } else if (verbId === 'sing') {
    sillyMark = 'notes'
    const v = vocalSound(actorName)
    if (v) cues.push({ at: 0.25, name: v })
    note = `${clause.subject.word.label} sings ${adverb ?? 'sweetly'}!`
  } else if (verbId === 'jump' || verbId === 'walk' || verbId === 'dance') {
    const v = verbId === 'jump' ? vocalSound(actorName) : objName === 'drum' ? 'drum' : null
    if (v) cues.push({ at: 0.25, name: v })
    else if (actorName === 'robot') cues.push({ at: 0.2, name: 'robot_whir' })
    note = `${clause.subject.word.label} ${clause.verb!.label}${adverb ? ` ${adverb}` : ''}!`
  } else if (verbId === 'sleep') {
    note = `${clause.subject.word.label} snoozes peacefully.`
  } else {
    const v = vocalSound(actorName)
    if (v) cues.push({ at: 0.2, name: v })
  }

  const baseActor: StageActor = {
    key: `${idx}-${actorName}`,
    concept: actorName,
    label: clause.subject.word.label,
    x: baseX,
    y: FLOOR_Y,
    scale,
    rotate: 0,
    squashY: 1,
    mood,
    ...(actorColour ? { colour: actorColour } : {}),
    tint,
    sillyMark,
    attached,
    prop,
  }

  const poseAt = (t: number): StageActor => {
    const p = clamp(t, 0, 1)
    const cycle = tense === 'progressive' ? 2 : 1
    const ph = (p * cycle) % 1
    let x = baseX
    let y = FLOOR_Y
    let rotate = 0
    let squashY = 1
    let currentProp = prop

    if (verbId === 'jump') {
      y = FLOOR_Y - arc(ph) * 95 * amp
      squashY = ph < 0.15 || ph > 0.85 ? 0.9 : 1.06
    } else if (verbId === 'walk') {
      x = baseX + Math.sin(p * Math.PI * 2 * cycle) * 85 * amp
      y = FLOOR_Y - Math.abs(Math.sin(p * Math.PI * 4 * cycle)) * 14
      rotate = Math.sin(p * Math.PI * 4 * cycle) * 5
    } else if (verbId === 'dance') {
      x = baseX + Math.sin(p * Math.PI * 4 * cycle) * 28 * amp
      y = FLOOR_Y - Math.abs(Math.sin(p * Math.PI * 4 * cycle)) * 22 * amp
      rotate = Math.sin(p * Math.PI * 4 * cycle) * 14 * amp
    } else if (verbId === 'sleep') {
      rotate = 10
      squashY = 0.94 + Math.sin(p * Math.PI * 2) * 0.03
    } else if (verbId === 'sing') {
      y = FLOOR_Y - Math.abs(Math.sin(p * Math.PI * 2)) * 12 * amp
      rotate = Math.sin(p * Math.PI * 2) * 7
    } else if (verbId === 'eat' && prop && objWorld?.affordances.includes('edible') && actorWorld?.actions?.includes('eat')) {
      currentProp = { ...prop, opacity: 1 - ease(p), scale: prop.scale * (1 - p * 0.65) }
      squashY = 1 + Math.sin(p * Math.PI * 6) * 0.06
    } else if ((verbId === 'sit' || verbId === 'ride') && prop) {
      const heavy = (actorWorld?.mass_kg ?? 10) >= 200
      const drop = ease(Math.min(1, p / 0.5))
      y = FLOOR_Y - (heavy ? 58 * (1 - drop) : 52)
      x = verbId === 'ride' ? baseX + Math.sin(p * Math.PI * 2) * (heavy ? 8 : 65) : baseX
      currentProp = {
        ...prop,
        x,
        scaleY: heavy ? 1 - 0.68 * drop : 1,
        rotate: heavy ? drop * 16 : 0,
        broken: heavy && p > 0.45,
      }
    } else if (verbId === 'drop' && prop) {
      const floats = objWorld?.mass_kg !== null && objWorld?.mass_kg !== undefined && objWorld.mass_kg <= 0.02
      const prog = ease(p)
      currentProp = floats
        ? { ...prop, y: prop.y - prog * 175, x: prop.x + Math.sin(p * Math.PI * 3) * 18 }
        : { ...prop, y: prop.y + prog * 112, rotate: prog * 28, scaleY: p > 0.8 ? 0.72 : 1 }
    } else if (mood === 'happy') {
      y = FLOOR_Y - arc(p) * 28
    } else if (mood === 'angry') {
      x = baseX + Math.sin(p * Math.PI * 8) * 6 * amp
    } else if (mood === 'surprised') {
      y = FLOOR_Y - arc(Math.min(1, p * 2)) * 38
    }

    return { ...baseActor, x, y, rotate, squashY, prop: currentProp }
  }

  return { clause, baseX, actor: baseActor, duration, cues, note, outcomes, facts, poseAt }
}

/** Directs a parsed script into a deterministic, rewindable stage sequence driven by Taxonomy and Etch facts. */
export function direct(script: Script, assets: TheatreAssets, stageWeather: 'sunny' | 'rainy', tense: VerbTense = 'present'): Performance {
  const sepia = tense === 'past'
  const rain = stageWeather === 'rainy' || script.clauses.some(c => c.rainCondition)
  const visibleClauses = script.clauses.filter(c => !c.rainCondition)
  const activeClauses =
    visibleClauses.length > 0
      ? visibleClauses
      : [{ subject: { word: { id: 'bear', label: 'bear', kind: 'actor' as const, concept: 'bear' } } }]

  const plans = activeClauses.map((clause, i) => buildPlan(clause, i, activeClauses.length, assets, rain, tense))

  // Group clauses into sequential beats: `but` / `because` start a new beat; `and` (or other) merges into the current beat.
  type Beat = { readonly via?: Clause['via']; readonly plans: { readonly index: number; readonly plan: Plan }[] }
  const beats: Beat[] = []
  for (const [index, plan] of plans.entries()) {
    const via = plan.clause.via
    if (beats.length === 0 || via === 'but' || via === 'because') {
      beats.push({ via, plans: [{ index, plan }] })
    } else {
      beats.at(-1)!.plans.push({ index, plan })
    }
  }
  const hasBecause = beats.some(b => b.via === 'because')
  // `because` flips playback so the cause beat plays before its effect beat.
  for (let i = 1; i < beats.length; i += 1) {
    if (beats[i]!.via === 'because') {
      const [cause] = beats.splice(i, 1)
      beats.splice(i - 1, 0, cause!)
    }
  }

  const outcomes = new Set<string>()
  const factsUsed = new Set<string>()
  const notes: string[] = []
  for (const plan of plans) {
    for (const o of plan.outcomes) outcomes.add(o)
    if (visibleClauses.length > 0) for (const f of plan.facts) factsUsed.add(f)
    notes.push(plan.note)
  }
  if (hasBecause) {
    outcomes.add('because-order')
    notes.unshift('Cause plays first, then the effect!')
  }
  if (script.ending === 'none') outcomes.add('loop')
  if (script.ending === '?') outcomes.add('question')
  if (script.ending === '!') outcomes.add('exclamation')

  const endless = script.ending === 'none'
  const spotlight = script.ending === '!'
  const clips: SequenceClip<StagePose>[] = []

  // Opening curtain beat
  const firstActors = plans.map(p => p.poseAt(0))
  clips.push({
    seconds: 0.45,
    cues: [{ at: 0, name: 'curtain' }],
    pose: t => ({
      curtain: ease(t),
      spotlight: false,
      rain,
      sepia,
      shakeX: 0,
      actors: firstActors,
      caption: 'Curtain up…',
    }),
  })
  if (rain) {
    clips[0] = {
      ...clips[0]!,
      cues: [
        { at: 0, name: 'curtain' },
        { at: 0.2, name: 'rain' },
      ],
    }
  }

  const finished = new Set<number>()
  for (const beat of beats) {
    const longest = Math.max(...beat.plans.map(entry => entry.plan.duration))
    const mergedCues = beat.plans.flatMap(entry => entry.plan.cues.map(c => ({ ...c, at: (c.at * entry.plan.duration) / longest })))
    const activeMap = new Map(beat.plans.map(entry => [entry.index, entry.plan]))
    const prevDone = new Set(finished)
    const isBut = beat.via === 'but' && prevDone.size > 0
    const captionBody = beat.plans.map(entry => entry.plan.note).join(' ')
    const caption = isBut ? `BUT… ${captionBody}` : captionBody
    const hasLoud = beat.plans.some(entry => entry.plan.clause.adverb === 'loudly')
    clips.push({
      seconds: longest,
      cues: mergedCues,
      pose: t => ({
        curtain: 1,
        spotlight,
        rain,
        sepia,
        shakeX: hasLoud ? Math.sin(t * Math.PI * 10) * (isBut ? 6 : 5) : 0,
        actors: plans.map((p, i) => {
          const running = activeMap.get(i)
          if (running) return running.poseAt(Math.min(1, (t * longest) / running.duration))
          if (prevDone.has(i)) return isBut ? { ...p.poseAt(1), mood: 'surprised' } : p.poseAt(1)
          return p.poseAt(0)
        }),
        caption,
      }),
    })
    for (const entry of beat.plans) finished.add(entry.index)
  }

  // Ending beat driven by punctuation!
  const endActors = plans.map(p => p.poseAt(1))
  if (script.ending === '.') {
    clips.push({
      seconds: 0.9,
      cues: [{ at: 0.1, name: 'applause' }],
      pose: t => ({
        curtain: 1,
        spotlight: false,
        rain,
        sepia,
        shakeX: 0,
        actors: endActors.map(a => ({ ...a, squashY: 1 - 0.14 * arc(t), rotate: 8 * arc(t) })),
        caption: notes[0]!,
      }),
    })
  } else if (script.ending === '!') {
    clips.push({
      seconds: 0.9,
      cues: [{ at: 0.1, name: 'applause' }],
      pose: t => ({
        curtain: 1,
        spotlight: true,
        rain,
        sepia,
        shakeX: Math.sin(t * Math.PI * 8) * 3,
        actors: endActors.map(a => ({ ...a, y: a.y - 20 * arc(t), mood: a.mood === 'neutral' ? 'surprised' : a.mood })),
        caption: notes[0]!,
      }),
    })
  } else if (script.ending === '?') {
    clips.push({
      seconds: 0.9,
      cues: [],
      pose: t => ({
        curtain: 1,
        spotlight: false,
        rain,
        sepia,
        shakeX: 0,
        actors: endActors.map(a => ({ ...a, rotate: Math.sin(t * Math.PI * 2) * 14, sillyMark: 'question' })),
        caption: 'Hmm… is that a question?',
      }),
    })
  } else {
    clips.push({
      seconds: 0.7,
      cues: [],
      pose: t => ({
        curtain: 1,
        spotlight: false,
        rain,
        sepia,
        shakeX: 0,
        actors: endActors.map(a => ({ ...a, y: a.y - 12 * arc(t), sillyMark: 'stop' })),
        caption: 'No full stop! Where does the sentence end?',
      }),
    })
  }

  return {
    story: sequence(clips),
    endless,
    outcomes: [...outcomes],
    notes,
    factsUsed: [...factsUsed],
    metaByName: assets.metaByName,
  }
}
