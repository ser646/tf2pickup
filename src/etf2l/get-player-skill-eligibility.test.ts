import { afterEach, describe, expect, it, vi } from 'vitest'
import { getPlayerSkillEligibility } from './get-player-skill-eligibility'

vi.mock('../environment', () => ({
  environment: { ETF2L_API_ENDPOINT: 'https://api.etf2l.org' },
}))

type TeamType = '6on6' | '9on9'

interface Match {
  id: number
  division: string | null
  competition: {
    id: number
    name: string
    category: string
    type: string
  }
  round: string
  time: number
}

function match(
  teamType: TeamType,
  season: number,
  division: string | null,
  options: { id?: number; round?: string; time?: number; cup?: boolean } = {},
): Match {
  const gamemode = teamType === '6on6' ? '6v6' : 'Highlander'
  const name = options.cup ? gamemode + ' Cup' : 'ETF2L ' + gamemode + ' Season ' + String(season)
  return {
    id: options.id ?? 1,
    division,
    competition: {
      id: options.id ?? season,
      name,
      category: options.cup ? gamemode + ' Cup' : gamemode,
      type: gamemode,
    },
    round: options.round ?? 'Round 1',
    time: options.time ?? 1_760_000_000 + season * 1_000,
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
  playerMatches: Partial<Record<TeamType, Match[]>>,
  options: {
    currentSeasons?: Partial<Record<TeamType, number>>
    secondPage?: Match[]
  } = {},
) {
  const fetch = vi.fn().mockImplementation((input: string | URL) => {
    const url = new URL(String(input))
    const teamType = url.searchParams.get('team_type') as TeamType
    const isPlayerQuery = url.searchParams.has('players')
    if (!isPlayerQuery) {
      const currentSeason = options.currentSeasons?.[teamType]
      return Promise.resolve(response(currentSeason ? [match(teamType, currentSeason, null)] : []))
    }

    const page = Number(url.searchParams.get('page') ?? '1')
    if (page > 1) {
      return Promise.resolve(response(teamType === '6on6' ? (options.secondPage ?? []) : []))
    }
    const matches = playerMatches[teamType] ?? []
    return Promise.resolve(response(matches, teamType === '6on6' && options.secondPage ? 2 : 1))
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
  ] as const)('maps 6v6 %s to skill level %i', async (division, maxLevel) => {
    const fetch = mockApi(
      { '6on6': [match('6on6', 53, division)] },
      { currentSeasons: { '6on6': 53, '9on9': 36 } },
    )
    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel,
      highestDivision: division,
      qualifyingMatches: 1,
    })
    expect(fetch).toHaveBeenCalled()
  })

  it('uses the current rostered division even when the player has no matches yet', async () => {
    mockApi({}, { currentSeasons: { '6on6': 53, '9on9': 36 } })
    await expect(
      getPlayerSkillEligibility(123, [
        { teamType: '6on6', seasonNumber: 53, division: 'Division 2' },
      ]),
    ).resolves.toEqual({
      maxLevel: 4,
      highestDivision: 'Division 2',
      qualifyingMatches: 0,
    })
  })

  it('uses the ongoing season even when the player has fewer than three matches', async () => {
    mockApi(
      { '6on6': [match('6on6', 53, 'Division 3')] },
      { currentSeasons: { '6on6': 53, '9on9': 36 } },
    )
    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel: 3,
      highestDivision: 'Division 3',
      qualifyingMatches: 1,
    })
  })

  it('uses only the three previous active seasons and ignores older higher divisions', async () => {
    mockApi(
      {
        '6on6': [
          ...Array.from({ length: 3 }, (_, i) => match('6on6', 49, 'Premiership', { id: i + 1 })),
          ...Array.from({ length: 3 }, (_, i) => match('6on6', 50, 'Low', { id: i + 11 })),
          ...Array.from({ length: 3 }, (_, i) => match('6on6', 51, 'Mid', { id: i + 21 })),
          ...Array.from({ length: 3 }, (_, i) => match('6on6', 52, 'High', { id: i + 31 })),
        ],
      },
      { currentSeasons: { '6on6': 53, '9on9': 36 } },
    )
    await expect(getPlayerSkillEligibility(123)).resolves.toMatchObject({
      maxLevel: 4,
      highestDivision: 'High',
      qualifyingMatches: 3,
    })
  })

  it('retains low-tier experience from seasons older than the previous three active seasons', async () => {
    mockApi(
      {
        '6on6': [
          ...Array.from({ length: 3 }, (_, i) =>
            match('6on6', 50, 'Unranked', { id: i + 1 }),
          ),
          ...Array.from({ length: 3 }, (_, i) =>
            match('6on6', 51, 'Unranked', { id: i + 11 }),
          ),
          ...Array.from({ length: 3 }, (_, i) =>
            match('6on6', 52, 'Unranked', { id: i + 21 }),
          ),
          match('6on6', 49, 'Open'),
        ],
      },
      { currentSeasons: { '6on6': 53, '9on9': 36 } },
    )
    await expect(getPlayerSkillEligibility(123)).resolves.toMatchObject({
      maxLevel: 2,
      highestDivision: 'Open',
    })
  })

  it('counts matches across multiple competitions in the same season', async () => {
    mockApi(
      {
        '6on6': [
          match('6on6', 52, 'High', { id: 100 }),
          match('6on6', 52, 'High', { id: 101 }),
          match('6on6', 52, 'Division 1', { id: 102 }),
        ],
      },
      { currentSeasons: { '6on6': 53, '9on9': 36 } },
    )
    await expect(getPlayerSkillEligibility(123)).resolves.toMatchObject({
      maxLevel: 4,
      qualifyingMatches: 3,
    })
  })

  it('does not count cups toward active seasons or experience', async () => {
    mockApi(
      {
        '6on6': Array.from({ length: 5 }, (_, i) =>
          match('6on6', 53, 'Premiership', { id: i + 1, cup: true }),
        ),
      },
      { currentSeasons: { '6on6': 53, '9on9': 36 } },
    )
    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel: 1,
      qualifyingMatches: 0,
    })
  })

  it('raises a season by one tier for three playoff matches or a Grand Final appearance', async () => {
    mockApi(
      {
        '6on6': [
          ...Array.from({ length: 3 }, (_, i) =>
            match('6on6', 52, 'Division 3', {
              id: i + 1,
              round: 'Semi-Final',
            }),
          ),
        ],
      },
      { currentSeasons: { '6on6': 53, '9on9': 36 } },
    )
    await expect(getPlayerSkillEligibility(123)).resolves.toMatchObject({
      maxLevel: 4,
      highestDivision: 'Division 3',
      qualifyingMatches: 3,
    })
  })

  it('decays older experience by one division every two full years', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-29T12:00:00.000Z'))
    mockApi(
      {
        '6on6': Array.from({ length: 3 }, (_, i) =>
          match('6on6', 51, 'High', {
            id: i + 1,
            time: Math.floor(new Date('2022-10-01T12:00:00.000Z').getTime() / 1000),
          }),
        ),
      },
      { currentSeasons: { '6on6': 53, '9on9': 36 } },
    )
    await expect(getPlayerSkillEligibility(123)).resolves.toMatchObject({
      maxLevel: 3,
      highestDivision: 'High',
    })
    vi.useRealTimers()
  })

  it.each([
    ['High', 3],
    ['Mid', 2],
    ['Division 1', 3],
    ['Division 2', 3],
    ['Division 3', 2],
    ['Low', 2],
  ] as const)(
    'converts Highlander %s experience to 6v6 skill level %i',
    async (division, maxLevel) => {
      mockApi(
        {
          '9on9': [match('9on9', 36, division)],
        },
        { currentSeasons: { '6on6': 53, '9on9': 36 } },
      )
      await expect(getPlayerSkillEligibility(123)).resolves.toMatchObject({
        maxLevel,
        highestDivision: division + ' (Highlander → 6v6)',
      })
    },
  )

  it('converts Highlander Premiership experience to 6v6 High', async () => {
    mockApi(
      {
        '9on9': Array.from({ length: 3 }, (_, i) =>
          match('9on9', 36, 'Premiership', { id: i + 1 }),
        ),
      },
      { currentSeasons: { '6on6': 53, '9on9': 36 } },
    )
    await expect(getPlayerSkillEligibility(123)).resolves.toEqual({
      maxLevel: 4,
      highestDivision: 'Premiership (Highlander → 6v6)',
      qualifyingMatches: 3,
    })
  })

  it('uses the documented player filter for both gamemodes and paginates history', async () => {
    const fetch = mockApi(
      { '6on6': [match('6on6', 52, 'Open')] },
      {
        currentSeasons: { '6on6': 53, '9on9': 36 },
        secondPage: [match('6on6', 51, 'Mid')],
      },
    )
    await getPlayerSkillEligibility(82350)

    const playerRequests = fetch.mock.calls
      .map(([input]) => new URL(String(input)))
      .filter(url => url.searchParams.has('players'))
    expect(playerRequests.some(url => url.searchParams.get('players') === '82350')).toBe(true)
    expect(playerRequests.every(url => url.searchParams.has('players[]') === false)).toBe(true)
    expect(playerRequests.every(url => url.searchParams.get('limit') === '50')).toBe(true)
    expect(playerRequests.some(url => url.searchParams.get('team_type') === '6on6')).toBe(true)
    expect(playerRequests.some(url => url.searchParams.get('team_type') === '9on9')).toBe(true)
    expect(playerRequests.some(url => url.searchParams.get('page') === '2')).toBe(true)
  })
})
