import type { Etf2lSkillVerification } from '../database/models/player.model'

export function getVerifiedSkillMaxLevel(
  verification: Pick<Etf2lSkillVerification, 'maxLevel' | 'qualifyingMatches'> | undefined,
): Etf2lSkillVerification['maxLevel'] {
  if (!verification || verification.qualifyingMatches < 3) {
    return 1
  }

  return verification.maxLevel
}
