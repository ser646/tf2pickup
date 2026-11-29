import { afterEach, describe, expect, it, vi } from 'vitest'
import { getPlayerCurrentTeams } from './get-player-current-teams'

vi.mock('../environment', () => ({
  environment: { ETF2L_API_ENDPOINT: 'https://api.etf2l.org' },
}))

const playerId = 82350

afterEach(() => vi.unstubAllGlobals())

describe('getPlayerCurrentTeams', () => {
  it('reads the latest regular-season division from the ETF2L V2 player response', async () => {
    const fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          player: {
            teams: [
              {
                type: '6v6',
                competitions: {
                  '100': {
                    category: '6v6 Season',
                    competition: 'ETF2L 6v6 Season 52',
                    division: { name: 'Division 3' },
                  },
                  '110': {
                    category: 'Season',
                    competition: 'ETF2L 6v6 Season 53',
                    division: { name: 'Division 2' },
                  },
                  '120': {
                    category: 'Cup',
                    competition: 'ETF2L 6v6 Cup',
                    division: { name: 'Premiership' },
                  },
                },
              },
              {
                type: 'Highlander',
                competitions: [
                  {
                    category: 'Highlander Season',
                    competition: 'Highlander Season 36',
                    division: { name: 'Premiership' },
                  },
                ],
              },
            ],
          },
        }),
        { status: 200 },
      ),
    )
    vi.stubGlobal('fetch', fetch)

    await expect(getPlayerCurrentTeams(playerId)).resolves.toEqual([
      { teamType: '6on6', seasonNumber: 53, division: 'Division 2' },
      { teamType: '9on9', seasonNumber: 36, division: 'Premiership' },
    ])
    expect(String(fetch.mock.calls[0]?.[0])).toBe(
      'https://api.etf2l.org/player/82350',
    )
  })

  it('supports the legacy response wrapper and competition category season number', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            response: {
              player: {
                teams: {
                  '0': {
                    type: '6on6',
                    competitions: {
                      '99': {
                        category: 'Season 53',
                        division: { name: 'High' },
                      },
                    },
                  },
                },
              },
            },
          }),
          { status: 200 },
        ),
      ),
    )

    await expect(getPlayerCurrentTeams(steamId)).resolves.toEqual([
      { teamType: '6on6', seasonNumber: 53, division: 'High' },
    ])
  })

  it('returns no current team data when the optional full-profile endpoint is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 404 })))
    await expect(getPlayerCurrentTeams(steamId)).resolves.toEqual([])
  })
})
