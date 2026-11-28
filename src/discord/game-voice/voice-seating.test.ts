import { describe, expect, it } from 'vitest'
import { GameState } from '../../database/models/game.model'
import { isVoiceSeatingState } from './voice-seating'

describe('isVoiceSeatingState()', () => {
  it.each([
    GameState.created,
    GameState.configuring,
    GameState.launching,
    GameState.started,
  ])('routes players while the game is %s', state => {
    expect(isVoiceSeatingState(state)).toBe(true)
  })

  it.each([GameState.ended, GameState.interrupted])(
    'does not route players while the game is %s',
    state => {
      expect(isVoiceSeatingState(state)).toBe(false)
    },
  )
})
