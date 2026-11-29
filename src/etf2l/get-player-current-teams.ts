import { z } from 'zod'
import type { SteamId64 } from '../shared/types/steam-id-64'
import { environment } from '../environment'

const divisionSchema = z.union([z.string(), z.object({ name: z.string() }).loose()])

const competitionSchema = z
  .object({
    category: z.string().nullable().optional(),
    competition: z.string().nullable().optional(),
    name: z.string().nullable().optional(),
    division: divisionSchema.nullable().optional(),
  })
  .loose()

const teamSchema = z
  .object({
    type: z.string(),
    competitions: z.unknown().optional(),
  })
  .loose()

const playerSchema = z
  .object({
    teams: z.unknown().optional(),
  })
  .loose()

const directPlayerResponseSchema = z.object({ player: playerSchema }).loose()
const wrappedPlayerResponseSchema = z
  .object({
    response: z.object({ player: playerSchema }).loose(),
  })
  .loose()

export interface Etf2lCurrentTeam {
  teamType: '6on6' | '9on9'
  seasonNumber: number
  division: string
}

export async function getPlayerCurrentTeams(steamId: SteamId64): Promise<Etf2lCurrentTeam[]> {
  const url = environment.ETF2L_API_ENDPOINT + '/player/' + steamId + '/full'
  let response: Response
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  } catch {
    return []
  }
  if (!response.ok) return []

  let body: unknown
  try {
    body = await response.json()
  } catch {
    return []
  }
  const directPlayer = directPlayerResponseSchema.safeParse(body)
  const wrappedPlayer = wrappedPlayerResponseSchema.safeParse(body)
  const player = directPlayer.success
    ? directPlayer.data.player
    : wrappedPlayer.success
      ? wrappedPlayer.data.response.player
      : undefined
  if (!player) return []
  const teams = parseEntries(player.teams, teamSchema)
  const currentTeams: Etf2lCurrentTeam[] = []

  for (const team of teams) {
    const normalizedType = team.type.toLowerCase()
    const teamType =
      normalizedType === '6on6' || normalizedType === '6v6'
        ? '6on6'
        : normalizedType === 'highlander' || normalizedType === '9on9' || normalizedType === '9v9'
          ? '9on9'
          : undefined
    if (!teamType) continue

    const competitions = parseEntries(team.competitions, competitionSchema)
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

function parseEntries<TSchema extends z.ZodType>(
  value: unknown,
  schema: TSchema,
): z.output<TSchema>[] {
  const values: unknown[] = Array.isArray(value)
    ? (value as unknown[])
    : value !== null && typeof value === 'object'
      ? Object.values(value as Record<string, unknown>)
      : []

  return values.flatMap(item => {
    const parsed = schema.safeParse(item)
    return parsed.success ? [parsed.data] : []
  })
}
