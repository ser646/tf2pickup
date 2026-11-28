import { z } from 'zod'
import { environment } from '../environment'
import { Etf2lApiError } from './errors/etf2l-api.error'

const matchSchema = z
  .object({
    competition: z.object({ id: z.number() }).loose(),
    division: z
      .union([z.string(), z.object({ name: z.string() }).loose()])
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

const pagesToCheck = 3
const matchesPerPage = 100
const minimumMatches = 3

/**
 * Checks completed ETF2L 6v6 matches. Three matches in the same competition
 * and division are required before that division can unlock a higher self-selected skill.
 * Only the newest 300 matches are inspected to keep API usage bounded.
 */
export async function getPlayerSkillEligibility(playerId: number): Promise<Etf2lSkillEligibility> {
  const matches: z.infer<typeof matchSchema>[] = []
  let lastPage = 1

  for (let page = 1; page <= Math.min(lastPage, pagesToCheck); page++) {
    const params = new URLSearchParams({
      'players[]': String(playerId),
      team_type: '6on6',
      scheduled: '0',
      limit: String(matchesPerPage),
      page: String(page),
    })
    const url = environment.ETF2L_API_ENDPOINT + '/matches?' + params.toString()
    const response = await fetch(url)
    if (!response.ok) {
      throw new Etf2lApiError(url, response, `${response.status} ${response.statusText}`)
    }

    const data = await matchesResponseSchema.parseAsync(await response.json())
    matches.push(...data.results.data)
    lastPage = data.results.last_page
  }

  const counts = new Map<string, { division: string; count: number }>()
  for (const match of matches) {
    const division =
      typeof match.division === 'string' ? match.division : (match.division?.name ?? '')
    if (!division) continue

    const key = `${match.competition.id}:${division.toLowerCase()}`
    const current = counts.get(key)
    counts.set(key, { division, count: (current?.count ?? 0) + 1 })
  }

  const qualifying = [...counts.values()].filter(item => item.count >= minimumMatches)
  const eligible = qualifying
    .map(item => ({ ...item, level: levelForDivision(item.division) }))
    .filter((item): item is typeof item & { level: 2 | 3 | 4 | 5 } => item.level !== undefined)
    .sort((a, b) => b.level - a.level || b.count - a.count)

  const highest = eligible[0]
  return highest
    ? {
        maxLevel: highest.level,
        highestDivision: highest.division,
        qualifyingMatches: highest.count,
      }
    : { maxLevel: 1, qualifyingMatches: 0 }
}

function levelForDivision(division: string): 2 | 3 | 4 | 5 | undefined {
  const normalized = division.trim().toLowerCase()
  if (/^premiership$/.test(normalized)) return 5
  if (/^(high|division\s*[12][a-z]?)$/.test(normalized)) return 4
  if (/^mid(?:\s|$)/.test(normalized)) return 3
  if (/^(open|low)(?:\s|$)/.test(normalized)) return 2
  return undefined
}
