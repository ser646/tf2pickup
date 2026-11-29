import { afterEach, describe, expect, it, vi } from 'vitest'
import { getPlayerSkillEligibility } from './get-player-skill-eligibility'

vi.mock('../environment', () => ({
  environment: { ETF2L_API_ENDPOINT: 'https://api.etf2l.org' },
}))

interface Match {\n  division: string | null\n  competitionId?: number\n}

function response(matches: Match[], lastPage = 1) {
  return new Response(
    JSON.stringify({
      results: {
        data: matches.map((match, index) => ({
          id: index + 1,
          ...(match.competitionId && match.competitionId > 0
            ? { competition: { id: match.competitionId } }
            : {}),
          division: match.division,
        })),
        last_page: lastPage,
      },
    }),
    { status: 200 },
  )
}

const matches = (division: string, count = 3, competitionId = 1): Match[] =>
  Array.from({ length: count }, () => ({ division, competitionId }))

afterEach(() => vi.unstubAllGlobals())

describe('getPlayerSkillEligibility', () => {
  it.each([
    ['Premiership', 5],
    ['Prem', 5],
    ['High', 4],
    ['Division 1', 4],
    ['Div 1', 4],
    ['Division 2a', 4],
    ['Mid', 3],
    ['Division 3', 3],
    ['Div 3', 3],
    ['Division 4', 3],
    ['Open', 2],
    ['Low', 2],
    ['Division 5', 2],
    ['Div 5', 2],
    ['Division 6', 2],
  ] as const)(
    'maps three completed %s matches in one competition to skill level %i',
    async (division, maxLevel) => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(matches(division))))
      await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
        maxLevel,
        highestDivision: division,
        qualifyingMatches: 3,
      })
    },
  )

  it('uses the highest qualifying division across competitions and seasons', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        response([
          ...matches('Open', 3, 10),
          ...matches('Low', 3, 11),
          ...matches('Mid', 3, 12),
          ...matches('Division 3', 3, 13),
          ...matches('High', 3, 14),
        ]),
      ),
    )
    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel: 4,
      highestDivision: 'High',
      qualifyingMatches: 3,
    })
  })

  it(
    'does not combine matches from different competitions to reach the three-match threshold',
    async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          response([
            ...matches('High', 2, 10),
            ...matches('High', 1, 11),
            ...matches('Open', 3, 12),
          ]),
        ),
      )
      await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
        maxLevel: 2,
        highestDivision: 'Open',
        qualifyingMatches: 3,
      })
    },
  )

  it(
    'does not unlock levels for matches without a recognized division or competition',
    async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          response([
            ...matches('Fresh', 3),
            ...matches('Division 8?', 3),
            ...matches('High', 3, 0),
          ]),
        ),
      )
      await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
        maxLevel: 1,
        qualifyingMatches: 0,
      })
    },
  )

  it(
    'uses the documented v2 players filter and only requests completed 6v6 matches',
    async () => {
      const fetch = vi.fn().mockResolvedValue(response([]))
      vi.stubGlobal('fetch', fetch)
      await getPlayerSkillEligibility(82350)
      const url = new URL(String(fetch.mock.calls[0]?.[0]))
      expect(url.origin).toBe('https://api.etf2l.org')
      expect(url.pathname).toBe('/matches')
      expect(url.searchParams.getAll('players')).toEqual(['82350'])
      expect(url.searchParams.has('players[]')).toBe(false)
      expect(url.searchParams.get('team_type')).toBe('6on6')
      expect(url.searchParams.get('scheduled')).toBe('0')
      expect(url.searchParams.has('limit')).toBe(false)
      expect(url.searchParams.get('page')).toBe('1')
    },
  )

  it('follows v2 pagination to inspect older player matches', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: {
              data: matches('Open', 3),
              last_page: 2,
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(response(matches('Mid', 3)))
    vi.stubGlobal('fetch', fetch)

    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel: 3,
      highestDivision: 'Mid',
      qualifyingMatches: 3,
    })
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(String(fetch.mock.calls[1]?.[0])).toContain('page=2')
  })
})
