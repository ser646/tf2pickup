import { z } from 'zod'
import { environment } from '../environment'
import { Etf2lApiError } from './errors/etf2l-api.error'

const matchSchema = z
  .object({
    division: z
      .union([z.string(), z.object({ name: z.string() }).loose()])
      .nullable()
      .optional(),
    competition: z
      .object({
        id: z.number().int().positive(),
      })
      .loose()
      .nullable()
      .optional(),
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

export interface Etf2lSkillEligibility {
  maxLevel: 1 | 2 | 3 | 4 | 5
  highestDivision?: string
  qualifyingMatches: number
}

const pagesToCheck = 50
const matchesRequiredInCompetition = 3

/**
 * Checks completed ETF2L 6v6 matches from the v2 API. A division only qualifies
 * after at least three completed matches in that same competition and division.
 * Up to 1,000 of the player's newest matches are inspected.
 */
export async function getPlayerSkillEligibility(playerId: number): Promise<Etf2lSkillEligibility> {
  const matches: z.infer<typeof matchSchema>[] = []
  let lastPage = 1
  const signal = AbortSignal.timeout(30_000)

  for (let page = 1; page <= Math.min(lastPage, pagesToCheck); page++) {
    const params = new URLSearchParams({
      team_type: '6on6',
      scheduled: '0',
      page: String(page),
    })
    // ETF2L API v2 documents this array filter under the players query parameter.
    params.append('players', String(playerId))
    const url = environment.ETF2L_API_ENDPOINT + '/matches?' + params.toString()
    const response = await fetch(url, { signal })
    if (!response.ok) {
      throw new Etf2lApiError(url, response, `${response.status} ${response.statusText}`)
    }

    const data = await matchesResponseSchema.parseAsync(await response.json())
    matches.push(...data.results.data)
    lastPage = data.results.last_page
  }

  interface DivisionCount {
    division: string
    level: 2 | 3 | 4 | 5
    count: number
  }
  const counts = new Map<string, DivisionCount>()
  for (const match of matches) {
    const division =
      typeof match.division === 'string' ? match.division : (match.division?.name ?? '')
    const competitionId = match.competition?.id
    if (!division || !competitionId) continue

    const level = levelForDivision(division)
    if (level === undefined) continue

    const key = String(competitionId) + ':' + division.trim().toLowerCase()
    const current = counts.get(key)
    counts.set(key, { division, level, count: (current?.count ?? 0) + 1 })
  }

  const highest = [...counts.values()]
    .filter(({ count }) => count >= matchesRequiredInCompetition)
    .sort((a, b) => b.level - a.level || b.count - a.count)[0]

  return highest
    ? {
        maxLevel: highest.level,
        highestDivision: highest.division,
        qualifyingMatches: highest.count,
      }
    : { maxLevel: 1, qualifyingMatches: 0 }
}

function levelForDivision(division: string): 2 | 3 | 4 | 5 | undefined {
  const normalized = division
    .trim()
    .toLowerCase()
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
  if (/\b(prem|premiership)\b/.test(normalized)) return 5
  if (/\b(high|div(?:ision)?\s*[12][a-z]?)\b/.test(normalized)) return 4
  if (/\b(mid|div(?:ision)?\s*[34][a-z]?)\b/.test(normalized)) return 3
  if (/\b(low|open|div(?:ision)?\s*[56][a-z]?)\b/.test(normalized)) return 2
  return undefined
}
