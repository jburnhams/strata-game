// Pure, deterministic 3D stage director for The Silly Theatre.
// Turns a parsed sentence + live Taxonomy world facts/colouring + Etch 3D model metadata into a rewindable `Sequence<StagePose>`.
import { sequence, type Sequence, type SequenceClip } from '../../engine'
import { formatMass, formatSize, type WorldConcept } from '../world'
import type { ColouringInfo, ModelMetaSummary, TheatreAssets, TheatreSoundName } from './assets'
import type { Clause, Script } from './parser'
import type { VerbTense } from './vocab'

export type Mood = 'neutral' | 'happy' | 'sad' | 'angry' | 'surprised' | 'sleep'
export type Verdict = 'free' | 'right' | 'wrong'
export type AudienceClip = 'idle' | 'applause' | 'boo'

export type RigClip =
  | 'idle'
  | 'walk'
  | 'talk'
  | 'laugh'
  | 'startled'
  | 'drink'
  | 'pleased'
  | 'grumpy'
  | 'shiver'
  | 'float'
  | 'jump'
  | 'dance'
  | 'sleep'
  | 'sit'
  | 'eat'
  | 'sad'
  | 'bow'
  | 'shrug'
  | 'drop'
  | 'wear'

export type AttachedProp = {
  readonly concept: string
  readonly colour?: 'red' | 'blue'
  readonly bone: 'head' | 'hand.R'
  readonly tilt: number
  readonly scale: number
}

export type StageProp = {
  readonly concept: string
  readonly colour?: 'red' | 'blue'
  readonly x: number
  readonly y: number
  readonly z: number
  readonly scale: number
  readonly scaleY: number
  readonly rotate: number
  readonly visible: boolean
  readonly broken: boolean
}

export type TomatoFlight = {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly spin: number
  readonly visible: boolean
}

export type StageActor = {
  readonly key: string
  readonly concept: string
  readonly label: string
  readonly x: number
  readonly y: number
  readonly z: number
  readonly turn: number
  readonly tilt: number
  readonly scale: number
  readonly clip: RigClip
  readonly clipT: number
  readonly mood: Mood
  readonly colour?: 'red' | 'blue'
  readonly tint: 'red' | 'blue' | null
  readonly sillyMark: 'none' | 'splat' | 'spark' | 'clank' | 'notes' | 'stop' | 'question'
  readonly attached: AttachedProp | null
  readonly prop: StageProp | null
}

export type StagePose = {
  readonly curtain: number
  readonly audienceClip: AudienceClip
  readonly audienceT: number
  readonly tomatoes: readonly TomatoFlight[]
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
  readonly metaByName: Readonly<Record<string, ModelMetaSummary>>
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const ease = (t: number) => t * t * (3 - 2 * t)
const arc = (t: number) => Math.sin(Math.PI * t)

const HIDDEN_TOMATOES: readonly TomatoFlight[] = [
  { x: 0, y: -2, z: 3, spin: 0, visible: false },
  { x: 0, y: -2, z: 3, spin: 0, visible: false },
  { x: 0, y: -2, z: 3, spin: 0, visible: false },
]

function findConcept(world: readonly WorldConcept[], name: string): WorldConcept | undefined {
  return world.find(c => c.name.toLowerCase() === name.toLowerCase())
}

function sizeToScale(sizeM: number | null | undefined, mod?: 'big' | 'tiny'): number {
  const base = sizeM ? clamp(0.75 + Math.log10(Math.max(0.05, sizeM) * 10 + 1) * 0.24, 0.72, 1.32) : 1
  if (mod === 'big') return clamp(base * 1.28, 0.9, 1.62)
  if (mod === 'tiny') return clamp(base * 0.62, 0.45, 0.9)
  return base
}

function vocalSound(conceptName: string): TheatreSoundName | null {
  const map: Record<string, TheatreSoundName> = {
    bear: 'bear_growl',
    frog: 'frog_croak',
    duck: 'duck_quack',
    cat: 'cat_meow',
    elephant: 'elephant_call',
    fox: 'fox_bark',
    penguin: 'penguin_honk',
    dragon: 'dragon_roar',
  }
  return map[conceptName] ?? null
}

function propImpactSound(objName: string): TheatreSoundName {
  const map: Partial<Record<string, TheatreSoundName>> = {
    shortcake: 'squish',
    apple: 'apple_thud',
    crown: 'crown_clink',
    glasses: 'glasses_clink',
    'top hat': 'hat_thud',
    bicycle: 'bicycle_clatter',
    drum: 'drum',
  }
  return map[objName] ?? 'thud'
}

function isAnyColour(concept: WorldConcept | undefined, colouring: ColouringInfo | undefined): boolean {
  if (colouring) return colouring.any_colour
  return concept?.category !== 'animals' && concept?.category !== 'food'
}

function moodToClip(mood: Mood): RigClip {
  if (mood === 'happy') return 'pleased'
  if (mood === 'sad') return 'sad'
  if (mood === 'angry') return 'grumpy'
  if (mood === 'surprised') return 'startled'
  if (mood === 'sleep') return 'sleep'
  return 'idle'
}

function tomatoArcs(t: number, targets: readonly number[]): readonly TomatoFlight[] {
  const starts = [-1.4, 0.1, 1.4]
  const delays = [0, 0.18, 0.34]
  return starts.map((sx, i) => {
    const local = (t - delays[i]!) / 0.62
    if (local <= 0 || local >= 1) return { x: sx, y: -0.4, z: 3.1, spin: 0, visible: false }
    const tx = targets[i % targets.length]!
    return {
      x: sx + (tx - sx) * local,
      y: -0.35 + 1.2 * local + arc(local) * 1.15,
      z: 3.1 * (1 - local),
      spin: local * 720,
      visible: true,
    }
  })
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

  const baseX = total === 1 ? 0 : total === 2 ? (idx === 0 ? -1.15 : 1.15) : -1.55 + (idx * 3.1) / (total - 1)
  const scale = sizeToScale(actorWorld?.size_m, clause.subject.size)
  const outcomes: string[] = []
  const facts: string[] = []
  const cues: { at: number; name: TheatreSoundName }[] = []

  if (actorWorld) facts.push(`${actorName}: ${formatSize(actorWorld)}, ${formatMass(actorWorld.mass_kg)}`)

  let tint: 'red' | 'blue' | null = null
  let actorColour: 'red' | 'blue' | undefined
  if (clause.subject.colour) {
    if (actorMeta?.hasParts) actorColour = clause.subject.colour
    if (!actorMeta?.hasParts || !isAnyColour(actorConcept, actorCol)) {
      tint = clause.subject.colour
      outcomes.push('silly-paint')
      facts.push(`${actorName}: natural colour (${clause.subject.colour} is silly!)`)
    }
  }

  const mood: Mood = clause.verb?.id === 'sleep' ? 'sleep' : (clause.mood ?? 'neutral')
  const adverb = clause.adverb
  const speed = adverb === 'slowly' ? 1.65 : adverb === 'quickly' ? 0.55 : 1
  const amp = adverb === 'loudly' ? 1.3 : adverb === 'quietly' ? 0.65 : 1
  const duration = 1.65 * speed

  const objWord = clause.object?.word
  const objName = objWord?.concept ?? objWord?.id
  const objConcept = objName ? findConcept(assets.world, objName) : undefined
  const objWorld = objConcept?.world
  const objMeta = objName ? assets.metaByName[objName] : undefined
  const rawObjColour = clause.object?.colour
  const objColour = rawObjColour && objMeta?.hasParts ? rawObjColour : undefined
  const objSizeScale = clause.object?.size === 'big' ? 1.3 : clause.object?.size === 'tiny' ? 0.68 : 1

  if (objName && objWorld) {
    const aff = objWorld.affordances.length > 0 ? objWorld.affordances.join(', ') : 'none'
    facts.push(`${objName}: ${formatMass(objWorld.mass_kg)}, ${aff}`)
    if (rawObjColour) {
      facts.push(objColour ? `${objName}: repainted ${rawObjColour} by Etch` : `${objName}: keeps natural colour`)
    }
  }

  const verbId = clause.verb?.id
  let attached: AttachedProp | null = null
  let prop: StageProp | null = null
  let sillyMark: StageActor['sillyMark'] = 'none'
  let clip: RigClip = moodToClip(mood)
  let note = `${clause.subject.word.label} takes the stage.`

  if (mood === 'sad') note = `${clause.subject.word.label} looks very sad.`
  if (mood === 'angry') note = `${clause.subject.word.label} looks cross!`
  if (mood === 'happy') note = `${clause.subject.word.label} beams happily.`
  if (mood === 'surprised') note = `${clause.subject.word.label} gasps in surprise!`

  if (verbId === 'wear' && objName) {
    const wearable = Boolean(objWorld?.affordances.includes('wearable'))
    const slot = objWorld?.wear_slot
    clip = 'wear'
    if (objName === 'umbrella') {
      attached = { concept: objName, ...(objColour ? { colour: objColour } : {}), bone: 'hand.R', tilt: 0, scale: objSizeScale }
      cues.push({ at: 0.15, name: 'umbrella_open' })
      note = rain
        ? `${clause.subject.word.label} stays dry under the umbrella!`
        : `${clause.subject.word.label} holds the umbrella up ready.`
      if (rain) outcomes.push('dry')
    } else if (wearable && (slot === 'head' || slot === 'eyes')) {
      attached = { concept: objName, ...(objColour ? { colour: objColour } : {}), bone: 'head', tilt: 0, scale: objSizeScale }
      note = `${clause.subject.word.label} wears the ${rawObjColour ? `${rawObjColour} ` : ''}${objWord!.label}.`
    } else {
      attached = { concept: objName, ...(objColour ? { colour: objColour } : {}), bone: 'head', tilt: 22, scale: objSizeScale }
      sillyMark = objWorld?.affordances.includes('edible') ? 'splat' : 'none'
      cues.push({ at: 0.35, name: propImpactSound(objName) })
      outcomes.push('silly-hat')
      note = `Silly! A ${objWord!.label} is not a hat!`
    }
  } else if (verbId === 'eat' && objName) {
    const actorCanEat = Boolean(actorWorld?.actions?.includes('eat'))
    const edible = Boolean(objWorld?.affordances.includes('edible'))
    clip = actorCanEat && edible ? 'eat' : 'shrug'
    prop = {
      concept: objName,
      ...(objColour ? { colour: objColour } : {}),
      x: baseX + 0.52,
      y: 0.12,
      z: 0.2,
      scale: 0.9 * objSizeScale,
      scaleY: 1,
      rotate: 0,
      visible: true,
      broken: false,
    }
    if (!actorCanEat) {
      sillyMark = 'spark'
      outcomes.push('cannot-eat')
      cues.push({ at: 0.3, name: 'thud' })
      note = `Oops! A ${clause.subject.word.label} cannot eat!`
    } else if (!edible) {
      sillyMark = 'clank'
      outcomes.push('cannot-eat')
      cues.push({ at: 0.3, name: propImpactSound(objName) })
      note = `Clank! You cannot eat a ${objWord!.label}!`
    } else {
      cues.push({ at: 0.35, name: objName === 'apple' ? 'apple_crunch' : 'chew' })
      note = `Yum! ${clause.subject.word.label} munches the ${objWord!.label}.`
    }
  } else if ((verbId === 'sit' || verbId === 'ride') && objName) {
    const actorMass = actorWorld?.mass_kg ?? 10
    const heavy = actorMass >= 200
    clip = heavy ? 'startled' : 'sit'
    prop = {
      concept: objName,
      ...(objColour ? { colour: objColour } : {}),
      x: baseX,
      y: 0,
      z: 0,
      scale: (verbId === 'ride' ? 1.05 : 0.95) * objSizeScale,
      scaleY: 1,
      rotate: 0,
      visible: true,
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
    clip = 'drop'
    prop = {
      concept: objName,
      ...(objColour ? { colour: objColour } : {}),
      x: baseX + 0.55,
      y: 1.05,
      z: 0.25,
      scale: 0.9 * objSizeScale,
      scaleY: 1,
      rotate: 0,
      visible: true,
      broken: false,
    }
    if (floats) {
      outcomes.push('float')
      cues.push({ at: 0.3, name: 'pop' })
      note = `Wheee! Only ${formatMass(mass)}, so the ${objWord!.label} floats up!`
    } else {
      cues.push({ at: 0.55, name: propImpactSound(objName) })
      if (objName === 'shortcake') sillyMark = 'splat'
      note = `Plop! ${clause.subject.word.label} drops the ${objWord!.label}.`
    }
  } else if (verbId === 'sing') {
    clip = 'talk'
    sillyMark = 'notes'
    const v = vocalSound(actorName)
    if (v) cues.push({ at: 0.25, name: v })
    note = `${clause.subject.word.label} sings ${adverb ?? 'sweetly'}!`
  } else if (verbId === 'jump' || verbId === 'walk' || verbId === 'dance') {
    clip = verbId
    const v = verbId === 'jump' ? vocalSound(actorName) : objName === 'drum' ? 'drum' : null
    if (v) cues.push({ at: 0.25, name: v })
    note = `${clause.subject.word.label} ${clause.verb!.label}${adverb ? ` ${adverb}` : ''}!`
  } else if (verbId === 'sleep') {
    clip = 'sleep'
    cues.push({ at: 0.25, name: 'snore' })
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
    y: 0,
    z: 0,
    turn: 0,
    tilt: 0,
    scale,
    clip,
    clipT: 0,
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
    let y = 0
    let turn = 0
    let tilt = 0
    let currentProp = prop

    if (verbId === 'jump') {
      y = arc(ph) * 0.72 * amp
    } else if (verbId === 'walk') {
      x = baseX + Math.sin(p * Math.PI * 2 * cycle) * 0.75 * amp
      turn = Math.cos(p * Math.PI * 2 * cycle) >= 0 ? 55 : -55
    } else if (verbId === 'dance') {
      x = baseX + Math.sin(p * Math.PI * 4 * cycle) * 0.28 * amp
      turn = Math.sin(p * Math.PI * 4 * cycle) * 24 * amp
    } else if (verbId === 'sleep') {
      tilt = 6
    } else if (verbId === 'sing') {
      y = Math.abs(Math.sin(p * Math.PI * 2)) * 0.08 * amp
    } else if (verbId === 'eat' && prop && objWorld?.affordances.includes('edible') && actorWorld?.actions?.includes('eat')) {
      const shrink = 1 - ease(p) * 0.85
      currentProp = { ...prop, scale: prop.scale * shrink, visible: p < 0.92 }
    } else if ((verbId === 'sit' || verbId === 'ride') && prop) {
      const heavy = (actorWorld?.mass_kg ?? 10) >= 200
      const drop = ease(Math.min(1, p / 0.5))
      y = heavy ? 0.36 * (1 - drop) : 0.34
      x = verbId === 'ride' ? baseX + Math.sin(p * Math.PI * 2) * (heavy ? 0.08 : 0.55) : baseX
      currentProp = {
        ...prop,
        x,
        scaleY: heavy ? 1 - 0.68 * drop : 1,
        rotate: heavy ? drop * 18 : 0,
        broken: heavy && p > 0.45,
      }
    } else if (verbId === 'drop' && prop) {
      const floats = objWorld?.mass_kg !== null && objWorld?.mass_kg !== undefined && objWorld.mass_kg <= 0.02
      const prog = ease(p)
      currentProp = floats
        ? { ...prop, y: prop.y + prog * 1.45, x: prop.x + Math.sin(p * Math.PI * 3) * 0.16 }
        : { ...prop, y: prop.y - prog * 0.95, rotate: prog * 28, scaleY: p > 0.8 ? 0.72 : 1 }
    } else if (mood === 'angry') {
      x = baseX + Math.sin(p * Math.PI * 8) * 0.05 * amp
    }

    return { ...baseActor, x, y, turn, tilt, clipT: ph, prop: currentProp }
  }

  return { clause, baseX, actor: baseActor, duration, cues, note, outcomes, facts, poseAt }
}

/** Directs a parsed script into a deterministic, rewindable 3D stage sequence driven by Taxonomy, Etch, and verdict. */
export function direct(
  script: Script,
  assets: TheatreAssets,
  stageWeather: 'sunny' | 'rainy',
  tense: VerbTense = 'present',
  verdict: Verdict = 'free',
): Performance {
  const sepia = tense === 'past'
  const rain = stageWeather === 'rainy' || script.clauses.some(c => c.rainCondition)
  const visibleClauses = script.clauses.filter(c => !c.rainCondition)
  const activeClauses =
    visibleClauses.length > 0
      ? visibleClauses
      : [{ subject: { word: { id: 'bear', label: 'bear', kind: 'actor' as const, concept: 'bear' } } }]

  const plans = activeClauses.map((clause, i) => buildPlan(clause, i, activeClauses.length, assets, rain, tense))
  const targets = plans.map(p => p.baseX)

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

  const firstActors = plans.map(p => p.poseAt(0))
  clips.push({
    seconds: 0.65,
    cues: rain
      ? [
          { at: 0, name: 'curtain' },
          { at: 0.2, name: 'rain' },
        ]
      : [{ at: 0, name: 'curtain' }],
    pose: t => ({
      curtain: ease(t),
      audienceClip: 'idle',
      audienceT: t,
      tomatoes: HIDDEN_TOMATOES,
      spotlight: false,
      rain,
      sepia,
      shakeX: 0,
      actors: firstActors,
      caption: 'Curtain up…',
    }),
  })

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
        audienceClip: 'idle',
        audienceT: t,
        tomatoes: HIDDEN_TOMATOES,
        spotlight,
        rain,
        sepia,
        shakeX: hasLoud ? Math.sin(t * Math.PI * 10) * 0.08 : 0,
        actors: plans.map((p, i) => {
          const running = activeMap.get(i)
          if (running) return running.poseAt(Math.min(1, (t * longest) / running.duration))
          if (prevDone.has(i)) return isBut ? { ...p.poseAt(1), mood: 'surprised', clip: 'startled', clipT: t } : p.poseAt(1)
          return p.poseAt(0)
        }),
        caption,
      }),
    })
    for (const entry of beat.plans) finished.add(entry.index)
  }

  const endActors = plans.map(p => p.poseAt(1))
  if (verdict === 'right') {
    clips.push({
      seconds: 1.35,
      cues: [{ at: 0.05, name: 'applause' }],
      pose: t => ({
        curtain: 1,
        audienceClip: 'applause',
        audienceT: t,
        tomatoes: HIDDEN_TOMATOES,
        spotlight: true,
        rain,
        sepia,
        shakeX: 0,
        actors: endActors.map(a => ({ ...a, clip: 'bow', clipT: t })),
        caption: `${notes[0]!} You did it!`,
      }),
    })
  } else if (verdict === 'wrong') {
    clips.push({
      seconds: 1.45,
      cues: [
        { at: 0.05, name: 'stage_boo' },
        { at: 0.58, name: 'tomato_splat' },
        { at: 0.76, name: 'tomato_splat' },
        { at: 0.92, name: 'tomato_splat' },
      ],
      pose: t => ({
        curtain: 1,
        audienceClip: 'boo',
        audienceT: t,
        tomatoes: tomatoArcs(t, targets),
        spotlight: false,
        rain,
        sepia,
        shakeX: Math.sin(t * Math.PI * 12) * 0.05,
        actors: endActors.map(a => ({ ...a, clip: 'shrug', clipT: t, sillyMark: 'splat' })),
        caption: 'Boo! Not quite — try again!',
      }),
    })
  } else if (script.ending === '.') {
    clips.push({
      seconds: 1.1,
      cues: [{ at: 0.08, name: 'applause' }],
      pose: t => ({
        curtain: 1,
        audienceClip: 'applause',
        audienceT: t,
        tomatoes: HIDDEN_TOMATOES,
        spotlight: false,
        rain,
        sepia,
        shakeX: 0,
        actors: endActors.map(a => ({ ...a, clip: 'bow', clipT: t })),
        caption: notes[0]!,
      }),
    })
  } else if (script.ending === '!') {
    clips.push({
      seconds: 1.1,
      cues: [{ at: 0.08, name: 'applause' }],
      pose: t => ({
        curtain: 1,
        audienceClip: 'applause',
        audienceT: t,
        tomatoes: HIDDEN_TOMATOES,
        spotlight: true,
        rain,
        sepia,
        shakeX: Math.sin(t * Math.PI * 8) * 0.04,
        actors: endActors.map(a => ({
          ...a,
          y: a.y + 0.14 * arc(t),
          clip: 'pleased',
          clipT: t,
          mood: a.mood === 'neutral' ? 'surprised' : a.mood,
        })),
        caption: notes[0]!,
      }),
    })
  } else if (script.ending === '?') {
    clips.push({
      seconds: 1.0,
      cues: [],
      pose: t => ({
        curtain: 1,
        audienceClip: 'idle',
        audienceT: t,
        tomatoes: HIDDEN_TOMATOES,
        spotlight: false,
        rain,
        sepia,
        shakeX: 0,
        actors: endActors.map(a => ({ ...a, clip: 'shrug', clipT: t, sillyMark: 'question' })),
        caption: 'Hmm… is that a question?',
      }),
    })
  } else {
    clips.push({
      seconds: 0.8,
      cues: [],
      pose: t => ({
        curtain: 1,
        audienceClip: 'idle',
        audienceT: t,
        tomatoes: HIDDEN_TOMATOES,
        spotlight: false,
        rain,
        sepia,
        shakeX: 0,
        actors: endActors.map(a => ({ ...a, clip: 'idle', clipT: t, sillyMark: 'stop' })),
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
