import { Tf2ClassName } from '../../shared/types/tf2-class-name'
import type { GamemodeConfig } from '../types/gamemode-config'

// The class is intentionally only an internal slot placeholder. Players choose their class
// directly on the game server, so 1v1 does not expose class selection or skill balancing in the queue.
export const onevone: GamemodeConfig = {
  teamCount: 2,
  autoBalance: false,
  classes: [
    {
      name: Tf2ClassName.scout,
      count: 1,
    },
  ],
}
