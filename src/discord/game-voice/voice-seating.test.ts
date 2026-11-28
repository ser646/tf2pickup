import { describe, expect, it } from 'vitest'
import { GameState } from '../../database/models/game.model'
import { isVoiceSeatingState } from './voice-seating'

describe('isVoiceSeatingState()', () => {
  it('allows routing players as soon as the server launches', () => {
    expect(isVoiceSeatingState(GameState.launching)).toBe(true)
  })

  it('continues routing players after the match starts', () => {
    expect(isVoiceSeatingState(GameState.started)).toBe(true)
  })

  it.each([GameState.created, GameState.configuring, GameState.ended, GameState.interrupted])(
    'does not route players while the game is %s',
    state => {
      expect(isVoiceSeatingState(state)).toBe(false)
    },
  )
})
