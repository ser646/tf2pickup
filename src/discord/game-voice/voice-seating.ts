import { GameState } from '../../database/models/game.model'

// Players should be routed as soon as the server launches, without waiting for match:started.
export const voiceSeatingStates = [GameState.launching, GameState.started] as const

export function isVoiceSeatingState(state: GameState): boolean {
  return voiceSeatingStates.includes(state as (typeof voiceSeatingStates)[number])
}
