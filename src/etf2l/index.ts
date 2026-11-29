import { getPlayerProfile } from './get-player-profile'
import { getPlayerSkillEligibility } from './get-player-skill-eligibility'\nimport { getPlayerCurrentTeams } from './get-player-current-teams'

export const etf2l = {
  getPlayerProfile,
  getPlayerSkillEligibility,\n  getPlayerCurrentTeams,
} as const
