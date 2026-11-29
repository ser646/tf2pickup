import { getPlayerProfile } from './get-player-profile'
import { getPlayerSkillEligibility } from './get-player-skill-eligibility'
import { getPlayerCurrentTeams } from './get-player-current-teams'

export const etf2l = {
  getPlayerProfile,
  getPlayerSkillEligibility,
  getPlayerCurrentTeams,
} as const
