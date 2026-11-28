import { GameState } from '../../database/models/game.model'

// Route players as soon as the game is created and keep routing them through the match.
export const voiceSeatingStates = [
  GameState.created,
  GameState.configuring,
  GameState.launching,
  GameState.started,
] as const

export function isVoiceSeatingState(state: GameState): boolean {
  return voiceSeatingStates.includes(state as (typeof voiceSeatingStates)[number])
}
