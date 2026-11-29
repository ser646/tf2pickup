import { z } from 'zod'
import { environment } from '../environment'
import { Etf2lApiError } from './errors/etf2l-api.error'

const matchSchema = z
  .object({
    division: z
      .union([z.string(), z.object({ name: z.string().nullable() }).loose()])
      .nullable()
      .optional(),
    competition: z
      .object({
        name: z.string().optional(),
        category: z.string().nullable().optional(),
      })
      .loose()
      .nullable()
      .optional(),
    time: z.number().int().nullable().optional(),
  })
  .loose()

const matchesResponseSchema = z.object({
  results: z
    .object({
      data: z.array(matchSchema),
      last_page: z.number().int().positive(),
    })
    .loose(),
})

type Etf2lMatch = z.infer<typeof matchSchema>
type TeamType = '6on6' | 'Highlander'

export interface Etf2lSkillEligibility {
  maxLevel: 1 | 2 | 3 | 4 | 5
  highestDivision?: string
  qualifyingMatches: number
}

const concurrentRequests = 8

/**
 * Uses the division from the player's most recently played regular ETF2L match.
 * The latest match is selected across both 6v6 and Highlander, regardless of season.
 */
export async function getPlayerSkillEligibility(
  playerId: number,
): Promise<Etf2lSkillEligibility> {
  const signal = AbortSignal.timeout(30_000)
  const matchesByType = await Promise.all(
    (['6on6', 'Highlander'] as const).map(teamType =>
      getPlayerMatches(playerId, teamType, signal),
    ),
  )

  const latest = matchesByType
    .flat()
    .filter(match => !isCup(match))
    .map(match => {
      const division =
        typeof match.division === 'string' ? match.division : (match.division?.name ?? '')
      const level = levelForDivision(division, match.teamType)
      return level === undefined || match.time === null || match.time === undefined
        ? undefined
        : { division, level, time: match.time, teamType: match.teamType }
    })
    .filter((match): match is NonNullable<typeof match> => match !== undefined)
    .sort((a, b) => b.time - a.time)[0]

  if (!latest) return { maxLevel: 1, qualifyingMatches: 0 }

  return {
    maxLevel: latest.level,
    highestDivision:
      latest.teamType === 'Highlander'
        ? latest.division + ' (Highlander → 6v6)'
        : latest.division,
    qualifyingMatches: 1,
  }
}

async function getPlayerMatches(
  playerId: number,
  teamType: TeamType,
  signal: AbortSignal,
): Promise<(Etf2lMatch & { teamType: TeamType })[]> {
  const firstPage = await fetchMatchPage(playerId, teamType, 1, signal)
  const pages: Etf2lMatch[][] = [firstPage.matches]

  for (let start = 2; start <= firstPage.lastPage; start += concurrentRequests) {
    const pageNumbers = Array.from(
      { length: Math.min(concurrentRequests, firstPage.lastPage - start + 1) },
      (_, index) => start + index,
    )
    const batch = await Promise.all(
      pageNumbers.map(async page => (await fetchMatchPage(playerId, teamType, page, signal)).matches),
    )
    pages.push(...batch)
  }

  return pages.flat().map(match => ({ ...match, teamType }))
}

async function fetchMatchPage(
  playerId: number,
  teamType: TeamType,
  page: number,
  signal: AbortSignal,
): Promise<{ matches: Etf2lMatch[]; lastPage: number }> {
  const params = new URLSearchParams({
    team_type: teamType,
    scheduled: '0',
    players: String(playerId),
    page: String(page),
  })
  const url = environment.ETF2L_API_ENDPOINT + '/matches?' + params.toString()
  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new Etf2lApiError(url, response, `${response.status} ${response.statusText}`)
  }

  const data = await matchesResponseSchema.parseAsync(await response.json())
  return { matches: data.results.data, lastPage: data.results.last_page }
}

function isCup(match: Etf2lMatch): boolean {
  const name = match.competition?.name?.toLowerCase() ?? ''
  const category = match.competition?.category?.toLowerCase() ?? ''
  return name.includes('cup') || category.includes('cup') || name.includes('nations')
}

function levelForDivision(division: string, teamType: TeamType): 1 | 2 | 3 | 4 | 5 | undefined {
  const normalized = division
    .trim()
    .toLowerCase()
    .replace(/[._-]+/g, ' ')
    .replace(/\\s+/g, ' ')
  if (teamType === 'Highlander') {
    if (/\\b(prem|premiership)\\b/.test(normalized)) return 4
    if (/\\b(high|div(?:ision)?\\s*1[a-z]?)\\b/.test(normalized)) return 3
    if (/\\b(mid)\\b/.test(normalized)) return 2
    if (/\\bdiv(?:ision)?\\s*2[a-z]?\\b/.test(normalized)) return 3
    if (/\\b(low|open|fresh|div(?:ision)?\\s*[3456][a-z]?)\\b/.test(normalized)) return 2
    return undefined
  }

  if (/\\b(prem|premiership)\\b/.test(normalized)) return 5
  if (/\\b(high|div(?:ision)?\\s*[12][a-z]?)\\b/.test(normalized)) return 4
  if (/\\b(mid|div(?:ision)?\\s*[34][a-z]?)\\b/.test(normalized)) return 3
  if (/\\b(low|open|fresh|div(?:ision)?\\s*[56][a-z]?)\\b/.test(normalized)) return 2
  return undefined
}
