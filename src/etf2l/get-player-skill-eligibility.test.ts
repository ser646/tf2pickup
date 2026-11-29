import { afterEach, describe, expect, it, vi } from 'vitest'
import { getPlayerSkillEligibility } from './get-player-skill-eligibility'

vi.mock('../environment', () => ({
  environment: { ETF2L_API_ENDPOINT: 'https://api.etf2l.org' },
}))

type TeamType = '6v6' | 'Highlander'

interface Match {
  id: number
  division: string | null
  competition: {
    name: string
    category: string
    type: TeamType
  }
  time: number
}

function match(
  division: string | null,
  time: number,
  options: { id?: number; teamType?: TeamType; cup?: boolean } = {},
): Match {
  const teamType = options.teamType ?? '6v6'
  return {
    id: options.id ?? 1,
    division,
    competition: {
      name: options.cup ? teamType + ' Cup' : 'ETF2L ' + teamType + ' Season 12',
      category: options.cup ? 'Cup' : 'Season',
      type: teamType,
    },
    time,
  }
}

function response(matches: Match[], lastPage = 1) {
  return new Response(
    JSON.stringify({
      results: {
        data: matches,
        current_page: 1,
        last_page: lastPage,
      },
      status: { code: 200, message: 'OK' },
    }),
    { status: 200 },
  )
}

function mockApi(pages: Match[][]) {
  const fetch = vi.fn().mockImplementation((input: string | URL) => {
    const url = new URL(String(input))
    const page = Number(url.searchParams.get('page') ?? '1')
    return Promise.resolve(response(pages[page - 1] ?? [], pages.length))
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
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
    ['Fresh', 2],
    ['Division 5', 2],
    ['Div 5', 2],
    ['Division 6', 2],
  ] as const)('maps the latest 6v6 %s match to skill level %i', async (division, maxLevel) => {
    mockApi([[match(division, 1_700_000_000)]])

    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel,
      highestDivision: division,
      qualifyingMatches: 1,
    })
  })

  it('uses the most recent match even when a much older match was Premiership', async () => {
    mockApi([
      [
        match('Low', 1_700_000_000, { id: 2 }),
        match('Premiership', 1_400_000_000, { id: 1 }),
      ],
    ])

    await expect(getPlayerSkillEligibility(130978)).resolves.toEqual({
      maxLevel: 2,
      highestDivision: 'Low',
      qualifyingMatches: 1,
    })
  })

  it('returns Mid for the supplied profile when its latest regular match is Mid', async () => {
    const fetch = mockApi([[match('Mid', 1_700_000_000)]])

    await expect(getPlayerSkillEligibility(130978)).resolves.toEqual({
      maxLevel: 3,
      highestDivision: 'Mid',
      qualifyingMatches: 1,
    })

    const requestUrl = new URL(String(fetch.mock.calls[0][0]))
    expect(requestUrl.pathname).toBe('/matches')
    expect(requestUrl.searchParams.get('players[]')).toBe('130978')
    expect(requestUrl.searchParams.get('scheduled')).toBe('0')
    expect(requestUrl.searchParams.get('limit')).toBe('100')
    expect(requestUrl.searchParams.has('team_type')).toBe(false)
  })

  it('compares the latest match across 6v6 and Highlander', async () => {
    mockApi([
      [
        match('Mid', 1_700_000_000, { teamType: 'Highlander' }),
        match('Premiership', 1_600_000_000, { teamType: '6v6' }),
      ],
    ])

    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel: 2,
      highestDivision: 'Mid (Highlander → 6v6)',
      qualifyingMatches: 1,
    })
  })

  it('converts the latest Highlander division to 6v6 skill level', async () => {
    mockApi([[match('Premiership', 1_700_000_000, { teamType: 'Highlander' })]])

    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel: 4,
      highestDivision: 'Premiership (Highlander → 6v6)',
      qualifyingMatches: 1,
    })
  })

  it(
    'continues to the next page when the newest matches are cups or have no division',
    async () => {
      mockApi([
        [match('Premiership', 1_800_000_000, { cup: true }), match(null, 1_700_000_000)],
        [match('Mid', 1_600_000_000)],
      ])

      await expect(getPlayerSkillEligibility(130978)).resolves.toEqual({
        maxLevel: 3,
        highestDivision: 'Mid',
        qualifyingMatches: 1,
      })
    },
  )

  it('ignores cups and returns Newbie when no ranked match exists', async () => {
    mockApi([[match('Premiership', 1_700_000_000, { cup: true }), match(null, 1_600_000_000)]])

    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel: 1,
      qualifyingMatches: 0,
    })
  })
})
