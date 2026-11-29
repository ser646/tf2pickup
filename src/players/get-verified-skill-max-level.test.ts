import { describe, expect, it } from 'vitest'
import { getVerifiedSkillMaxLevel } from './get-verified-skill-max-level'

describe('getVerifiedSkillMaxLevel', () => {
  it('only unlocks Newbie before ETF2L history has been verified', () => {
    expect(getVerifiedSkillMaxLevel(undefined)).toBe(1)
  })

  it('does not trust results from the retired v1 API', () => {
    expect(
      getVerifiedSkillMaxLevel({ maxLevel: 5, qualifyingMatches: 10 }),
    ).toBe(1)
  })

  it('does not unlock higher levels when no qualifying match was found', () => {
    expect(
      getVerifiedSkillMaxLevel({ apiVersion: 2, maxLevel: 3, qualifyingMatches: 0 }),
    ).toBe(1)
  })

  it.each([
    [2, 1],
    [3, 1],
    [4, 1],
    [5, 1],
  ] as const)(
    'uses v2 verified level %i when a qualifying match exists',
    (maxLevel, matches) => {
      expect(
        getVerifiedSkillMaxLevel({ apiVersion: 2, maxLevel, qualifyingMatches: matches }),
      ).toBe(maxLevel)
    },
  )
})
