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
        name: z.string().optional(),
        category: z.string().nullable().optional(),
        type: z.string().nullable().optional(),
      })
      .loose()
      .nullable()
      .optional(),
    round: z.string().nullable().optional(),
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
type TeamType = '6on6' | '9on9'

interface Etf2lCurrentTeam {
  teamType: TeamType
  seasonNumber: number
  division: string
}

interface PlayerMatch extends Etf2lMatch {
  teamType: TeamType
}

interface SeasonExperience {
  key: string
  seasonNumber: number
  teamType: TeamType
  matchCount: number
  highestLevel: 1 | 2 | 3 | 4 | 5
  hasLowestTier: boolean
  highestDivision?: string
  lowestTierDivision?: string
  playoffMatches: number
  grandFinal: boolean
  latestMatchTime: number
}

export interface Etf2lSkillEligibility {
  maxLevel: 1 | 2 | 3 | 4 | 5
  highestDivision?: string
  qualifyingMatches: number
}

const matchesPerPage = 50
const pagesToCheck = 20
const concurrentRequests = 8
const twoYearsInSeconds = 2 * 365.25 * 24 * 60 * 60

/**
 * Implements ETF2L Rule 2.7 for 6v6 skill onboarding:
 * - the ongoing season counts immediately,
 * - the three previous active seasons count (three matches makes a season active),
 * - Highlander experience is converted to 6v6,
 * - cups are excluded, playoffs can raise a season by one tier,
 * - older experience decays every two full years.
 */
export async function getPlayerSkillEligibility(
  playerId: number,
  currentTeams: Etf2lCurrentTeam[] = [],
): Promise<Etf2lSkillEligibility> {
  const signal = AbortSignal.timeout(30_000)
  const teamTypes: TeamType[] = ['6on6', '9on9']

  const [currentSeasons, matchesByType] = await Promise.all([
    Promise.all(teamTypes.map(teamType => getCurrentSeasonNumber(teamType, signal))),
    Promise.all(teamTypes.map(teamType => getPlayerMatches(playerId, teamType, signal))),
  ])

  const currentSeasonByType = new Map(
    teamTypes.flatMap((teamType, index) => {
      const seasonNumber = currentSeasons[index]
      return seasonNumber ? [[teamType, seasonNumber] as const] : []
    }),
  )
  for (const currentTeam of currentTeams) {
    const currentSeason = currentSeasonByType.get(currentTeam.teamType)
    if (currentSeason === undefined || currentTeam.seasonNumber > currentSeason) {
      currentSeasonByType.set(currentTeam.teamType, currentTeam.seasonNumber)
    }
  }
  interface SkillCandidate {
    level: 1 | 2 | 3 | 4 | 5
    division: string
    matches: number
    label: string
  }
  const candidates: SkillCandidate[] = []
  for (const currentTeam of currentTeams) {
    const currentSeason = currentSeasonByType.get(currentTeam.teamType)
    if (currentSeason === undefined || currentSeason !== currentTeam.seasonNumber) continue
    const level = levelForDivision(currentTeam.division, currentTeam.teamType)
    if (level === undefined) continue
    const label =
      currentTeam.teamType === '9on9'
        ? currentTeam.division + ' (Highlander → 6v6)'
        : currentTeam.division
    candidates.push({
      level,
      division: currentTeam.division,
      matches: 0,
      label,
    })
  }

  const seasons = collectSeasonExperience(matchesByType.flat())
  const previousActiveSeasons = seasons
    .filter(
      season =>
        season.matchCount >= 3 && currentSeasonByType.get(season.teamType) !== season.seasonNumber,
    )
    .sort((a, b) => b.latestMatchTime - a.latestMatchTime)
    .slice(0, 3)
  const previousActiveSeasonKeys = new Set(previousActiveSeasons.map(season => season.key))
  for (const season of seasons) {
    if (!season.highestDivision) continue
    const isCurrentSeason = currentSeasonByType.get(season.teamType) === season.seasonNumber
    const isPreviousActiveSeason = previousActiveSeasonKeys.has(season.key)
    const isLowestTierSeason = season.hasLowestTier
    if (!isCurrentSeason && !isPreviousActiveSeason && !isLowestTierSeason) continue

    let level = isCurrentSeason || isPreviousActiveSeason ? season.highestLevel : 2
    if (
      (isCurrentSeason || isPreviousActiveSeason) &&
      (season.playoffMatches >= 3 || season.grandFinal)
    ) {
      level = Math.min(5, level + 1) as 1 | 2 | 3 | 4 | 5
    }

    if (!isCurrentSeason && isPreviousActiveSeason) {
      const decayPeriods = Math.max(
        0,
        Math.floor((Date.now() / 1000 - season.latestMatchTime) / twoYearsInSeconds),
      )
      level = decayLevel(level, decayPeriods)
    }

    const candidateDivision =
      isCurrentSeason || isPreviousActiveSeason
        ? season.highestDivision
        : (season.lowestTierDivision ?? season.highestDivision)
    candidates.push({
      level,
      division: candidateDivision,
      matches: season.matchCount,
      label:
        season.teamType === '9on9' ? candidateDivision + ' (Highlander → 6v6)' : candidateDivision,
    })
  }

  const highest = candidates.sort((a, b) => b.level - a.level || b.matches - a.matches)[0]
  return highest
    ? {
        maxLevel: highest.level,
        highestDivision: highest.label,
        qualifyingMatches: highest.matches,
      }
    : { maxLevel: 1, qualifyingMatches: 0 }
}

async function getCurrentSeasonNumber(
  teamType: TeamType,
  signal: AbortSignal,
): Promise<number | undefined> {
  const { matches } = await fetchMatchPage(teamType, 1, signal)
  return matches
    .filter(match => !isCup(match))
    .map(match =>
      getSeasonNumber((match.competition?.name ?? '') + ' ' + (match.competition?.category ?? '')),
    )
    .find((season): season is number => season !== undefined)
}

async function getPlayerMatches(
  playerId: number,
  teamType: TeamType,
  signal: AbortSignal,
): Promise<PlayerMatch[]> {
  const firstPage = await fetchMatchPage(teamType, 1, signal, playerId)
  const lastPage = Math.min(firstPage.lastPage, pagesToCheck)
  const pages: Etf2lMatch[][] = [firstPage.matches]

  for (let start = 2; start <= lastPage; start += concurrentRequests) {
    const pageNumbers = Array.from(
      { length: Math.min(concurrentRequests, lastPage - start + 1) },
      (_, index) => start + index,
    )
    const batch = await Promise.all(
      pageNumbers.map(
        async page => (await fetchMatchPage(teamType, page, signal, playerId)).matches,
      ),
    )
    pages.push(...batch)
  }

  return pages.flat().map(match => ({ ...match, teamType }))
}

async function fetchMatchPage(
  teamType: TeamType,
  page: number,
  signal: AbortSignal,
  playerId?: number,
): Promise<{ matches: Etf2lMatch[]; lastPage: number }> {
  const params = new URLSearchParams({
    team_type: teamType === '9on9' ? 'Highlander' : '6on6',
    scheduled: '0',
    page: String(page),
    limit: String(matchesPerPage),
  })
  if (playerId !== undefined) params.append('players', String(playerId))

  const url = environment.ETF2L_API_ENDPOINT + '/matches?' + params.toString()
  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new Etf2lApiError(url, response, `${response.status} ${response.statusText}`)
  }

  const data = await matchesResponseSchema.parseAsync(await response.json())
  return { matches: data.results.data, lastPage: data.results.last_page }
}

function collectSeasonExperience(matches: PlayerMatch[]): SeasonExperience[] {
  const seasons = new Map<string, SeasonExperience>()

  for (const match of matches) {
    if (isCup(match)) continue
    const seasonNumber = getSeasonNumber(
      (match.competition?.name ?? '') + ' ' + (match.competition?.category ?? ''),
    )
    if (seasonNumber === undefined) continue

    const key = match.teamType + ':' + String(seasonNumber)
    let season = seasons.get(key)
    if (!season) {
      season = {
        key,
        seasonNumber,
        teamType: match.teamType,
        matchCount: 0,
        highestLevel: 1,
        hasLowestTier: false,
        playoffMatches: 0,
        grandFinal: false,
        latestMatchTime: 0,
      }
      seasons.set(key, season)
    }

    season.matchCount++
    season.latestMatchTime = Math.max(season.latestMatchTime, match.time ?? 0)

    const division =
      typeof match.division === 'string' ? match.division : (match.division?.name ?? '')
    const level = levelForDivision(division, match.teamType)
    if (level === 2) {
      season.hasLowestTier = true
      season.lowestTierDivision ??= division
    }
    if (level !== undefined && level > season.highestLevel) {
      season.highestLevel = level
      season.highestDivision = division
    }

    if (isPlayoffRound(match.round)) {
      season.playoffMatches++
      if (/grand.?final/i.test(match.round ?? '')) season.grandFinal = true
    }
  }

  return [...seasons.values()]
}

function getSeasonNumber(name: string | undefined): number | undefined {
  const match = name ? /\bseason\s*(\d+)\b/i.exec(name) : undefined
  return match?.[1] ? Number.parseInt(match[1], 10) : undefined
}

function isCup(match: Etf2lMatch): boolean {
  const name = match.competition?.name?.toLowerCase() ?? ''
  const category = match.competition?.category?.toLowerCase() ?? ''
  return name.includes('cup') || category.includes('cup') || name.includes('nations')
}

function isPlayoffRound(round: string | null | undefined): boolean {
  return /play.?off|quarter.?final|semi.?final|grand.?final|\bfinals?\b/i.test(round ?? '')
}

function levelForDivision(division: string, teamType: TeamType): 1 | 2 | 3 | 4 | 5 | undefined {
  const normalized = division
    .trim()
    .toLowerCase()
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
  if (teamType === '9on9') {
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

function decayLevel(level: 1 | 2 | 3 | 4 | 5, periods: number): 1 | 2 | 3 | 4 | 5 {
  const decay: Record<1 | 2 | 3 | 4 | 5, (1 | 2 | 3 | 4 | 5)[]> = {
    1: [1],
    2: [2],
    3: [3, 2],
    4: [4, 3, 3, 2],
    5: [5, 4, 4, 3, 3, 2],
  }
  const steps = decay[level]
  return steps[Math.min(periods, steps.length - 1)]!
}
