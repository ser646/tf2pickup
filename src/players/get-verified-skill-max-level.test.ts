import { describe, expect, it } from 'vitest'
import { getVerifiedSkillMaxLevel } from './get-verified-skill-max-level'

describe('getVerifiedSkillMaxLevel', () => {
  it('only unlocks Newbie before ETF2L history has been verified', () => {
    expect(getVerifiedSkillMaxLevel(undefined)).toBe(1)
  })

  it('does not trust results from the retired v1 API', () => {
    expect(getVerifiedSkillMaxLevel({ maxLevel: 5, qualifyingMatches: 10 })).toBe(1)
  })

  it('rechecks old v2 results produced by the previous broken filter', () => {
    expect(
      getVerifiedSkillMaxLevel({
        apiVersion: 2,
        maxLevel: 1,
        qualifyingMatches: 0,
      }),
    ).toBe(1)
    expect(
      getVerifiedSkillMaxLevel({
        apiVersion: 2,
        maxLevel: 4,
        qualifyingMatches: 10,
      }),
    ).toBe(1)
  })

  it('rejects cached verification results from before the corrected history lookup', () => {
    expect(
      getVerifiedSkillMaxLevel({
        apiVersion: 2,
        verificationVersion: 3,
        maxLevel: 1,
        qualifyingMatches: 0,
      }),
    ).toBe(1)
    expect(
      getVerifiedSkillMaxLevel({
        apiVersion: 2,
        verificationVersion: 3,
        maxLevel: 4,
        qualifyingMatches: 12,
      }),
    ).toBe(1)
  })

  it('rejects cached results from the previous highest-division algorithm', () => {
    expect(
      getVerifiedSkillMaxLevel({
        apiVersion: 2,
        verificationVersion: 4,
        maxLevel: 5,
        qualifyingMatches: 12,
      }),
    ).toBe(1)
  })

  it('accepts verification results from the latest-match algorithm', () => {
    expect(
      getVerifiedSkillMaxLevel({
        apiVersion: 2,
        verificationVersion: 5,
        maxLevel: 4,
        qualifyingMatches: 0,
      }),
    ).toBe(4)
  })

  it('does not unlock higher levels when no ranked match was found', () => {
    expect(
      getVerifiedSkillMaxLevel({
        apiVersion: 2,
        verificationVersion: 5,
        maxLevel: 1,
        qualifyingMatches: 0,
      }),
    ).toBe(1)
  })

  it.each([
    [2, 3],
    [3, 3],
    [4, 3],
    [5, 3],
  ] as const)(
    'uses the current verified level %i when a qualifying match exists',
    (maxLevel, matches) => {
      expect(
        getVerifiedSkillMaxLevel({
          apiVersion: 2,
          verificationVersion: 5,
          maxLevel,
          qualifyingMatches: matches,
        }),
      ).toBe(maxLevel)
    },
  )
})
