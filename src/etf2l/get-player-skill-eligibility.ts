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
        type: z.string().nullable().optional(),
      })
      .loose()
      .nullable()
      .optional(),
    time: z.union([z.number(), z.string()]).nullable().optional(),
  })
  .loose()

const matchesResponseSchema = z.object({
  results: z
    .object({
      data: z.array(matchSchema),
      current_page: z.number().int().positive().optional(),
      last_page: z.number().int().positive().optional(),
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

const matchesPerPage = 100

/**
 * ETF2L API v2 documents "players" as an array query parameter and returns
 * matches newest-first. We deliberately query both formats together so the
 * newest official match wins, regardless of season or game mode.
 */
export async function getPlayerSkillEligibility(playerId: number): Promise<Etf2lSkillEligibility> {
  const signal = AbortSignal.timeout(30_000)

  for (let page = 1; ; page++) {
    const pageResult = await fetchMatchPage(playerId, page, signal)
    const latest = pageResult.matches
      .filter(match => !isCup(match))
      .map(match => {
        const division =
          typeof match.division === 'string' ? match.division : (match.division?.name ?? '')
        const teamType = teamTypeForMatch(match)
        const level = teamType ? levelForDivision(division, teamType) : undefined
        const time = matchTimestamp(match.time)
        return level === undefined || time === undefined
          ? undefined
          : { division, level, time, teamType }
      })
      .filter((match): match is NonNullable<typeof match> => match !== undefined)
      .sort((a, b) => b.time - a.time)[0]

    if (latest) {
      return {
        maxLevel: latest.level,
        highestDivision:
          latest.teamType === 'Highlander'
            ? latest.division + ' (Highlander → 6v6)'
            : latest.division,
        qualifyingMatches: 1,
      }
    }

    if (page >= (pageResult.lastPage ?? page)) break
  }

  return { maxLevel: 1, qualifyingMatches: 0 }
}

async function fetchMatchPage(
  playerId: number,
  page: number,
  signal: AbortSignal,
): Promise<{ matches: Etf2lMatch[]; lastPage?: number }> {
  const params = new URLSearchParams({
    scheduled: '0',
  })\n  params.append('players[]', String(playerId))\n  const url = environment.ETF2L_API_ENDPOINT + '/matches?' + params.toString()\n  const response = await fetch(url, { signal })\n  if (!response.ok) {\n    throw new Etf2lApiError(url, response, `${response.status} ${response.statusText}`)\n  }\n\n  const data = await matchesResponseSchema.parseAsync(await response.json())\n  return { matches: data.results.data, lastPage: data.results.last_page }\n}\n\nfunction teamTypeForMatch
    limit: String(matchesPerPage),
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

function teamTypeForMatch(match: Etf2lMatch): TeamType | undefined {
  const type = match.competition?.type?.toLowerCase() ?? ''
  if (type === '6v6' || type === '6on6' || type === '6 vs 6') return '6on6'
  if (type === 'highlander') return 'Highlander'
  return undefined
}

function matchTimestamp(time: number | string | null | undefined): number | undefined {
  if (typeof time === 'number' && Number.isFinite(time)) return time
  if (typeof time === 'string') {
    const parsed = Date.parse(time)
    if (Number.isFinite(parsed)) return parsed
  }
  return undefined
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
    .replace(/\s+/g, ' ')
  if (teamType === 'Highlander') {
    if (/\b(prem|premiership)\b/.test(normalized)) return 4
    if (/\b(high|div(?:ision)?\s*1[a-z]?)\b/.test(normalized)) return 3
    if (/\b(mid)\b/.test(normalized)) return 2
    if (/\bdiv(?:ision)?\s*2[a-z]?\b/.test(normalized)) return 3
    if (/\b(low|open|fresh|div(?:ision)?\s*[3456][a-z]?)\b/.test(normalized)) return 2
    return undefined
  }

  if (/\b(prem|premiership)\b/.test(normalized)) return 5
  if (/\b(high|div(?:ision)?\s*[12][a-z]?)\b/.test(normalized)) return 4
  if (/\b(mid|div(?:ision)?\s*[34][a-z]?)\b/.test(normalized)) return 3
  if (/\b(low|open|fresh|div(?:ision)?\s*[56][a-z]?)\b/.test(normalized)) return 2
  return undefined
}
