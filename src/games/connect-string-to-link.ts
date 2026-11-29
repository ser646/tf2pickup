import { lookup } from 'node:dns/promises'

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

  let server = connect.server
  // Steam's connect protocol works most reliably with an IPv4 literal. Resolve
  // the hostname on every render, but preserve it as a fallback if server-side
  // DNS is temporarily unavailable so the Join button never loses its action.
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(server)) {
    try {
      server = (await lookup(server, { family: 4 })).address
    } catch {
      // Keep the hostname; the browser can still hand the protocol URL to Steam.
    }
  }

  let address = server
  if (connect.port) address += ':' + String(connect.port)
  if (connect.password) address += '/' + connect.password

  return 'steam://connect/' + address
}
