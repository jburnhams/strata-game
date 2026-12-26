import type { ProfileOut, ScoreOut, Settings, SystemStatus } from '../api'

export const defaultSettings: Settings = {
  etch_url: 'http://127.0.0.1:8376',
  default_look: 'child-vivid',
}

export const initialProfiles: ProfileOut[] = [
  { id: 1, name: 'Fox', avatar: 'fox', created: '2026-12-20T10:00:00Z' },
  { id: 2, name: 'Otter', avatar: 'otter', created: '2026-12-20T10:05:00Z' },
]

export const initialScores: ScoreOut[] = [
  {
    id: 1,
    profile_id: 2,
    profile_name: 'Otter',
    profile_avatar: 'otter',
    game_slug: 'boing-box',
    mode: 'classic',
    pack: 'animals',
    score: 248,
    highest_tier: 6,
    duration_s: 145,
    created: '2026-12-20T11:00:00Z',
  },
  {
    id: 2,
    profile_id: 1,
    profile_name: 'Fox',
    profile_avatar: 'fox',
    game_slug: 'boing-box',
    mode: 'classic',
    pack: 'animals',
    score: 164,
    highest_tier: 5,
    duration_s: 98,
    created: '2026-12-20T11:15:00Z',
  },
]

export const systemStatus: SystemStatus = {
  version: '0.1.0',
  commit: 'abc1234',
  python: '3.13.18',
  platform: 'linux',
  started_at: '2026-12-20T08:00:00Z',
  profiles: initialProfiles.length,
  scores: initialScores.length,
  storage_entries: 2,
  home_bytes: 12_288,
  folders: [{ name: 'home', path: '/home/ada/.game', exists: true, total_bytes: 512e9, free_bytes: 210.4e9 }],
  services: [],
}

export const systemNearlyFull: SystemStatus = {
  ...systemStatus,
  folders: [{ name: 'home', path: '/home/ada/.game', exists: true, total_bytes: 512e9, free_bytes: 18e9 }],
}

export function makeSilentWav(samples = 400, sampleRate = 8000): Uint8Array {
  const dataBytes = samples * 2
  const buf = new ArrayBuffer(44 + dataBytes)
  const view = new DataView(buf)
  const write = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(offset + i, s.charCodeAt(i))
  }
  write(0, 'RIFF')
  view.setUint32(4, 36 + dataBytes, true)
  write(8, 'WAVE')
  write(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  write(36, 'data')
  view.setUint32(40, dataBytes, true)
  return new Uint8Array(buf)
}

export const PIXEL_PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='),
  c => c.charCodeAt(0),
)
