// Sound URLs from Etch plus a gentle Web Audio bell chime fallback so a right day plays as a tune.

import { etchBestSoundUrl } from '../../api'

const SOUNDS = {
  tap: ['potion shop', 'tap'],
  lever: ['potion shop', 'ratchet'],
  bell: ['potion shop', 'bell'],
  miss: ['potion shop', 'bounce'],
  cheer: ['potion shop', 'chime'],
  retry: ['potion shop', 'grunt'],
  bakeryBell: ['bakery', 'bell'],
  bakerGiggle: ['badger', 'giggle'],
  potionStir: ['potion shop', 'stir'],
  potionPop: ['potion shop', 'pop'],
  rabbitCheer: ['rabbit', 'cheer'],
  rabbitYawn: ['rabbit', 'yawn'],
  goatCheer: ['goat', 'cheer'],
  goatYawn: ['goat', 'yawn'],
  penguinCheer: ['penguin', 'cheer'],
  frogGiggle: ['frog', 'giggle'],
  dragonCheer: ['dragon', 'cheer'],
  dragonYawn: ['dragon', 'yawn'],
} as const satisfies Readonly<Record<string, readonly [concept: string, action: string]>>

export type SoundName = keyof typeof SOUNDS

export const soundUrls = () =>
  Object.fromEntries(Object.entries(SOUNDS).map(([name, [concept, action]]) => [name, etchBestSoundUrl(concept, action)])) as Record<
    SoundName,
    string
  >

const NOTE_HZ: Readonly<Record<string, number>> = {
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
}

export function playBellNote(note: string, muted: boolean): void {
  if (muted || typeof AudioContext === 'undefined') return
  const freq = NOTE_HZ[note] ?? 440
  const ctx = new AudioContext()
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'triangle'
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0.18, ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55)
  osc.connect(gain).connect(ctx.destination)
  osc.start()
  osc.stop(ctx.currentTime + 0.55)
  osc.onended = () => void ctx.close().catch(() => undefined)
}
