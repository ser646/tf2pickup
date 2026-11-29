import { afterEach, describe, expect, it, vi } from 'vitest'
import { getPlayerSkillEligibility } from './get-player-skill-eligibility'

vi.mock('../environment', () => ({
  environment: { ETF2L_API_ENDPOINT: 'https://api.etf2l.org' },
}))

function response(divisions: (string | null)[], lastPage = 1) {
  return new Response(
    JSON.stringify({
      results: {
        data: divisions.map((division, index) => ({
          id: index + 1,
          competition: { id: index + 1 },
          division,
        })),
        last_page: lastPage,
      },
    }),
    { status: 200 },
  )
}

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
  ] as const)('maps a completed %s match to skill level %i', async (division, maxLevel) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response([division])))
    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel,
      highestDivision: division,
      qualifyingMatches: 1,
    })
  })

  it('uses the highest division found across competitions and seasons', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(response(['Open', 'Low', 'Mid', 'Division 3', 'High'])),
    )
    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel: 4,
      highestDivision: 'High',
      qualifyingMatches: 1,
    })
  })

  it('does not unlock levels for matches without a recognized division', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response([null, 'Fresh', 'Division 8?'])))
    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel: 1,
      qualifyingMatches: 0,
    })
  })

  it('uses the v2 players filter and only requests completed 6v6 matches', async () => {
    const fetch = vi.fn().mockResolvedValue(response([]))
    vi.stubGlobal('fetch', fetch)
    await getPlayerSkillEligibility(82350)
    const url = new URL(String(fetch.mock.calls[0]?.[0]))
    expect(url.origin).toBe('https://api.etf2l.org')
    expect(url.pathname).toBe('/matches')
    expect(url.searchParams.getAll('players[]')).toEqual(['82350'])
    expect(url.searchParams.has('players')).toBe(false)
    expect(url.searchParams.get('team_type')).toBe('6on6')
    expect(url.searchParams.get('scheduled')).toBe('0')
    expect(url.searchParams.has('limit')).toBe(false)
    expect(url.searchParams.get('page')).toBe('1')
  })

  it('follows v2 pagination to inspect older player matches', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: {
              data: ['Open'].map(division => ({ division })),
              last_page: 2,
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(response(['Mid']))
    vi.stubGlobal('fetch', fetch)

    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel: 3,
      highestDivision: 'Mid',
      qualifyingMatches: 1,
    })
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(String(fetch.mock.calls[1]?.[0])).toContain('page=2')
  })
})
