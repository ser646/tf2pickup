import { describe, expect, it } from 'vitest'
import { getVerifiedSkillMaxLevel } from './get-verified-skill-max-level'

describe('getVerifiedSkillMaxLevel', () => {
  it('only unlocks Newbie before ETF2L history has been verified', () => {
    expect(getVerifiedSkillMaxLevel(undefined)).toBe(1)
  })

  it('does not trust legacy levels without three qualifying matches', () => {
    expect(getVerifiedSkillMaxLevel({ maxLevel: 3, qualifyingMatches: 0 })).toBe(1)
    expect(getVerifiedSkillMaxLevel({ maxLevel: 3, qualifyingMatches: 2 })).toBe(1)
  })

  it.each([
    [2, 3],
    [3, 3],
    [4, 3],
    [5, 3],
  ] as const)('uses the verified level %i when qualifying history exists', (maxLevel, matches) => {
    expect(getVerifiedSkillMaxLevel({ maxLevel, qualifyingMatches: matches })).toBe(maxLevel)
  })
})
