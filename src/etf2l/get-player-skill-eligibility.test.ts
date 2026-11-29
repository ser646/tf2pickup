import { afterEach, describe, expect, it, vi } from 'vitest'
import { getPlayerSkillEligibility } from './get-player-skill-eligibility'

vi.mock('../environment', () => ({
  environment: { ETF2L_API_ENDPOINT: 'https://api.etf2l.org' },
}))

type TeamType = '6on6' | 'Highlander'

interface Match {
  id: number
  division: string | null
  competition: {
    name: string
    category: string
  }
  time: number
}

function match(
  division: string | null,
  time: number,
  options: { id?: number; teamType?: TeamType; cup?: boolean } = {},
): Match {
  const teamType = options.teamType ?? '6on6'
  const modeName = teamType === '6on6' ? '6v6' : 'Highlander'
  return {
    id: options.id ?? 1,
    division,
    competition: {
      name: options.cup ? modeName + ' Cup' : 'ETF2L ' + modeName + ' Season 12',
      category: options.cup ? 'Cup' : 'Season',
    },
    time,
  }
}

function response(matches: Match[], lastPage = 1) {
  return new Response(
    JSON.stringify({
      results: {
        data: matches,
        last_page: lastPage,
      },
    }),
    { status: 200 },
  )
}

function mockApi(
  matches: Partial<Record<TeamType, Match[]>>,
  options: { secondPage?: Match[] } = {},
) {
  const fetch = vi.fn().mockImplementation((input: string | URL) => {
    const url = new URL(String(input))
    const teamType = url.searchParams.get('team_type') as TeamType
    const page = Number(url.searchParams.get('page') ?? '1')
    const pageMatches = page === 1 ? (matches[teamType] ?? []) : (options.secondPage ?? [])
    return Promise.resolve(
      response(pageMatches, page === 1 && teamType === '6on6' && options.secondPage ? 2 : 1),
    )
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
    mockApi({ '6on6': [match(division, 1_700_000_000)] })
    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel,
      highestDivision: division,
      qualifyingMatches: 1,
    })
  })

  it('uses the most recent match even when a much older match was Premiership', async () => {
    mockApi({
      '6on6': [
        match('Premiership', 1_400_000_000, { id: 1 }),
        match('Low', 1_700_000_000, { id: 2 }),
      ],
    })

    await expect(getPlayerSkillEligibility(130978)).resolves.toEqual({
      maxLevel: 2,
      highestDivision: 'Low',
      qualifyingMatches: 1,
    })
  })

  it('compares the latest match across 6v6 and Highlander', async () => {
    mockApi({
      '6on6': [match('Premiership', 1_600_000_000)],
      Highlander: [match('Mid', 1_700_000_000, { teamType: 'Highlander' })],
    })

    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel: 2,
      highestDivision: 'Mid (Highlander → 6v6)',
      qualifyingMatches: 1,
    })
  })

  it('converts the latest Highlander division to 6v6 skill level', async () => {
    mockApi({
      Highlander: [match('Premiership', 1_700_000_000, { teamType: 'Highlander' })],
    })

    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel: 4,
      highestDivision: 'Premiership (Highlander → 6v6)',
      qualifyingMatches: 1,
    })
  })

  it('checks the complete history, including matches on later pages', async () => {
    const fetch = mockApi(
      { '6on6': [match('Premiership', 1_400_000_000)] },
      { secondPage: [match('Open', 1_700_000_000)] },
    )

    await expect(getPlayerSkillEligibility(82350)).resolves.toEqual({
      maxLevel: 2,
      highestDivision: 'Open',
      qualifyingMatches: 1,
    })

    const playerRequests = fetch.mock.calls.map(([input]) => new URL(String(input)))
    expect(playerRequests.every(url => url.searchParams.get('players') === '82350')).toBe(true)
    expect(playerRequests.some(url => url.searchParams.get('page') === '2')).toBe(true)
    expect(playerRequests.some(url => url.searchParams.get('team_type') === 'Highlander')).toBe(\n      true,\n    )
  })

  it('ignores cups and returns Newbie when no ranked match exists', async () => {
    mockApi({
      '6on6': [match('Premiership', 1_700_000_000, { cup: true })],
      Highlander: [match(null, 1_600_000_000, { teamType: 'Highlander' })],
    })

    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel: 1,
      qualifyingMatches: 0,
    })
  })
})
