import { z } from 'zod'
import type { SteamId64 } from '../shared/types/steam-id-64'
import { environment } from '../environment'
import { Etf2lApiError } from './errors/etf2l-api.error'

const divisionSchema = z.union([z.string(), z.object({ name: z.string() }).loose()])

const competitionSchema = z
  .object({
    category: z.string().nullable().optional(),
    competition: z.string().nullable().optional(),
    name: z.string().nullable().optional(),
    division: divisionSchema.nullable().optional(),
  })
  .loose()

const competitionsSchema = z.union([
  z.array(competitionSchema),
  z.record(z.string(), competitionSchema),
])

const teamSchema = z
  .object({
    type: z.string(),
    competitions: competitionsSchema.nullable().optional(),
  })
  .loose()

const teamsSchema = z.union([z.array(teamSchema), z.record(z.string(), teamSchema)])

const playerSchema = z
  .object({
    teams: teamsSchema.optional(),
  })
  .loose()

const fullPlayerResponseSchema = z.union([
  z.object({ player: playerSchema }).loose(),
  z.object({ response: z.object({ player: playerSchema }).loose() }).loose(),
])

export interface Etf2lCurrentTeam {
  teamType: '6on6' | '9on9'
  seasonNumber: number
  division: string
}

export async function getPlayerCurrentTeams(steamId: SteamId64): Promise<Etf2lCurrentTeam[]> {
  const url = environment.ETF2L_API_ENDPOINT + '/player/' + steamId + '/full'
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  if (response.status === 404) return []
  if (!response.ok) {
    throw new Etf2lApiError(url, response, String(response.status) + ' ' + response.statusText)
  }

  const data = await fullPlayerResponseSchema.parseAsync(await response.json())
  const player = 'player' in data ? data.player : data.response.player
  const teams = Array.isArray(player.teams) ? player.teams : Object.values(player.teams ?? {})
  const currentTeams: Etf2lCurrentTeam[] = []

  for (const team of teams) {
    const normalizedType = team.type.toLowerCase()
    const teamType =
      normalizedType === '6on6' || normalizedType === '6v6'
        ? '6on6'
        : normalizedType === 'highlander' || normalizedType === '9on9' || normalizedType === '9v9'
          ? '9on9'
          : undefined
    if (!teamType || !team.competitions) continue

    const competitions = Array.isArray(team.competitions)
      ? team.competitions
      : Object.values(team.competitions)
    const latestSeason = competitions
      .filter(competition => {
        const category = competition.category?.toLowerCase() ?? ''
        const name = competition.competition ?? competition.name ?? ''
        return (
          (category.includes('season') || /season\s*\d+/i.test(name + ' ' + category)) &&
          !category.includes('cup') &&
          !name.toLowerCase().includes('cup')
        )
      })
      .map(competition => {
        const name = competition.competition ?? competition.name ?? ''
        const season = /\bseason\s*(\d+)\b/i.exec(name + ' ' + (competition.category ?? ''))?.[1]
        const division =
          typeof competition.division === 'string'
            ? competition.division
            : (competition.division?.name ?? '')
        return {
          seasonNumber: season ? Number.parseInt(season, 10) : undefined,
          division,
        }
      })
      .filter(
        (competition): competition is { seasonNumber: number; division: string } =>
          competition.seasonNumber !== undefined && competition.division.length > 0,
      )
      .sort((a, b) => b.seasonNumber - a.seasonNumber)[0]

    if (latestSeason) currentTeams.push({ teamType, ...latestSeason })
  }

  return currentTeams
}
