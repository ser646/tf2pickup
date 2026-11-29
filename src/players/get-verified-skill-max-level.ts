import type { Etf2lSkillVerification } from '../database/models/player.model'

type Verification = Pick<
  Etf2lSkillVerification,
  'apiVersion' | 'verificationVersion' | 'maxLevel' | 'qualifyingMatches'
>

export function getVerifiedSkillMaxLevel(
  verification: Verification | undefined,
): Etf2lSkillVerification['maxLevel'] {
  if (
    verification?.apiVersion !== 2 ||
    verification.verificationVersion !== 4 ||
    verification.qualifyingMatches < 1
  ) {
    return 1
  }

  return verification.maxLevel
}
