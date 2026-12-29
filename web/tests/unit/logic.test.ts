import { readFileSync } from 'node:fs'
import { colorSchemeScript, format } from 'strata-react'
import { describe, expect, it } from 'vite-plus/test'
import {
  etchBaseUrl,
  etchInstanceUrl,
  etchModelUrl,
  etchSoundUrl,
  etchPictureUrl,
  profileProblem,
  storageBaseUrl,
  taxonomyBaseUrl,
  taxonomyConceptsUrl,
} from '../../src/api'
import { systemNearlyFull, systemStatus } from '../../src/mocks/fixtures'
import { describeDisk, homeDisk } from '../../src/screens/SystemScreen'

describe('api helpers', () => {
  it('validates player nicknames', () => {
    expect(profileProblem('Fox')).toBeUndefined()
    expect(profileProblem('  ')).toBe('Enter a nickname for this player.')
    expect(profileProblem('x'.repeat(41))).toBe('Use at most 40 characters for the nickname; this is 41.')
    expect(storageBaseUrl(1, 'boing-box')).toBe('/api/profiles/1/games/boing-box/storage')
    expect(etchPictureUrl('cat', 64)).toBe('/api/etch/v1/pictures/cat?format=svg&background=transparent')
    expect(etchPictureUrl('cat', 64, 'noto')).toBe('/api/etch/v1/pictures/cat?format=svg&background=transparent&look=noto')
    expect(etchInstanceUrl(7)).toBe('/api/etch/v1/instances/7/model.glb')
    expect(etchInstanceUrl(7, '#aabbcc', 'low')).toBe('/api/etch/v1/instances/7/model.glb?colour=%23aabbcc&detail=low')
    expect(etchInstanceUrl(7, undefined, 'full')).toBe('/api/etch/v1/instances/7/model.glb?detail=full')
    expect(etchSoundUrl(7)).toBe('/api/etch/v1/sounds/7.wav')
    expect(etchModelUrl('chair')).toBe('/api/etch/v1/models/chair/model.glb')
    expect(etchModelUrl('chair', 'oak', 'low')).toBe('/api/etch/v1/models/chair/model.glb?variant=oak&detail=low')
    expect(etchModelUrl('chair', '', '', 'red', 'oak material')).toBe(
      '/api/etch/v1/models/chair/model.glb?colour=red&material=oak+material',
    )
    expect(etchModelUrl('townhouse', '', 'full', '', '', { walls: '#c47a5e', door: '' }, { walls: 'brick material', roof: '' })).toBe(
      '/api/etch/v1/models/townhouse/model.glb?detail=full&colour.walls=%23c47a5e&material.walls=brick+material',
    )
    expect(etchBaseUrl()).toBe('/api/etch')
    expect(taxonomyBaseUrl()).toBe('/api/taxonomy')
    expect(taxonomyConceptsUrl()).toBe('/api/taxonomy/v1/concepts')
  })
})

describe('System disk description', () => {
  it('reads disk space and formats thresholds', () => {
    expect(homeDisk(systemStatus)?.size).toBe(512e9)
    expect(homeDisk({ ...systemStatus, folders: [] })).toBeUndefined()
    expect(describeDisk(systemStatus)).toBe(`Everything is running. The data disk is 59% full, with ${format.bytes(210.4e9)} free.`)
    expect(describeDisk(systemNearlyFull)).toMatch(/Free space before scores stop saving\.$/)
    expect(describeDisk(systemStatus, false)).toMatch(/^The server is not answering\. When last read/)
    expect(describeDisk({ ...systemStatus, folders: [] })).toBe('Everything is running. The data disk could not be read.')
    expect(describeDisk({ ...systemStatus, folders: [] }, false)).toBe('The server is not answering.')
    const filling = { ...systemStatus, folders: [{ name: 'home', path: '/x', exists: true, total_bytes: 100, free_bytes: 15 }] }
    expect(describeDisk(filling)).toMatch(/Nothing needs doing yet\.$/)
  })
})

describe('index.html', () => {
  it('inlines the colour-scheme script', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
    expect(html).toContain(`<script>${colorSchemeScript()}</script>`)
  })
})
