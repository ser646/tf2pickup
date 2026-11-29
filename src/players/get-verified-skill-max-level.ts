import type { Etf2lSkillVerification } from '../database/models/player.model'

export function getVerifiedSkillMaxLevel(
  verification:
    | Pick<Etf2lSkillVerification, 'apiVersion' | 'maxLevel' | 'qualifyingMatches'>
    | undefined,
): Etf2lSkillVerification['maxLevel'] {
  if (!verification || verification.apiVersion !== 2 || verification.qualifyingMatches < 1) {
    return 1
  }

  return verification.maxLevel
}
