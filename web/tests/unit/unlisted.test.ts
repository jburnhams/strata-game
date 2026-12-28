import { describe, expect, it } from 'vite-plus/test'
import { listening, unlisted } from '../../src/speech/unlisted'

describe('listening', () => {
  it('notes each chunk that is in neither list, and passes the chunks on', () => {
    const split = listening('a game', ['Hello'], ['there'], text => text.split(', '))
    expect(split('Hello, there, stranger, ')).toEqual(['Hello', 'there', 'stranger', ''])
    expect([...unlisted]).toEqual(['a game: stranger'])
    unlisted.clear() // or the check after each test would fail this one
  })
})
