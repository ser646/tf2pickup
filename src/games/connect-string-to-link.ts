import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

const dnsCache = new Map<string, { address: string; expiresAt: number }>()
const dnsCacheTtlMs = 60_000
const dnsNegativeCacheTtlMs = 5_000
const dnsLookupTimeoutMs = 1_500

interface SteamConnect {
  server: string
  port?: number
  password?: string
}

const parseConnectString = (connect: string): SteamConnect | undefined => {
  const match = /^connect\s+([^:;]+)(?::(\d+))?(?:;\s*password\s+(.+))?$/.exec(connect.trim())
  if (!match?.[1]) return undefined

  return {
    server: match[1],
    ...(match[2] ? { port: Number.parseInt(match[2], 10) } : {}),
    ...(match[3] ? { password: match[3] } : {}),
  }
}

export const connectStringToLink = async (connectString: string): Promise<string | undefined> => {
  const connect = parseConnectString(connectString)
  if (!connect) return undefined

  // Steam's steam://connect handler stopped resolving DNS hostnames. Resolve the
  // public hostname for the protocol URL while keeping the hostname in the visible
  // connect command copied by the player.
  let server = connect.server
  if (!isIP(server)) {
    const cached = dnsCache.get(server)
    if (cached && cached.expiresAt > Date.now()) {
      server = cached.address
    } else {
      let timer: ReturnType<typeof setTimeout> | undefined
      const resolved = await Promise.race([
        lookup(server, { family: 4 })
          .then(result => result.address)
          .catch(() => server),
        new Promise<string>(resolve => {
          timer = setTimeout(() => {
            resolve(server)
          }, dnsLookupTimeoutMs)
        }),
      ])
      if (timer) clearTimeout(timer)
      server = resolved
      dnsCache.set(connect.server, {
        address: server,
        expiresAt:
          Date.now() + (server === connect.server ? dnsNegativeCacheTtlMs : dnsCacheTtlMs),
      })
    }
  }

  let address = server
  if (connect.port) address += `:${connect.port}`
  if (connect.password) address += `/${connect.password}`

  return `steam://connect/${address}`
}
